import "server-only";
import { randomInt } from "node:crypto";
import { db } from "@/lib/db";
import type { BookingSource, BookingStatus, PaymentMethod } from "@/generated/prisma/enums";
import { quote, round2 } from "@/lib/pricing";
import { zonedToUtc } from "@/lib/time";
import { audit } from "./audit";
import { ACTIVE_BOOKING_STATUSES } from "./availability";

/** An error whose message is safe to show to the person using the app. */
export class BookingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BookingError";
  }
}

const OVERLAP_MESSAGE =
  "That time has just been taken on this station. Please choose another slot.";

/** True when PostgreSQL rejected a write because of the Booking_no_overlap constraint. */
export function isOverlapError(error: unknown) {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    const e = current as { code?: unknown; message?: unknown; meta?: unknown; cause?: unknown };
    const text = `${String(e.code ?? "")} ${String(e.message ?? "")} ${e.meta ? JSON.stringify(e.meta) : ""}`;
    if (text.includes("23P01") || text.includes("Booking_no_overlap")) return true;
    current = e.cause;
  }
  return false;
}

const REFERENCE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function newReference() {
  let code = "";
  for (let i = 0; i < 6; i++) code += REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)];
  return `NX-${code}`;
}

async function hasOverlap(stationId: string, startAt: Date, endAt: Date, excludeId?: string) {
  const clash = await db.booking.findFirst({
    where: {
      stationId,
      status: { in: [...ACTIVE_BOOKING_STATUSES] },
      startAt: { lt: endAt },
      endAt: { gt: startAt },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });
  return Boolean(clash);
}

export type CreateBookingInput = {
  stationId: string;
  startAt: Date;
  durationMinutes: number;
  players: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  gameId?: string | null;
  notes?: string | null;
  userId?: string | null;
  phoneVerified: boolean;
  source: BookingSource;
  status: BookingStatus;
  createdById?: string | null;
  /** Staff may place a booking on a station that is hidden from online booking. */
  allowOfflineStation?: boolean;
  couponCode?: string | null;
};

export type CouponResult =
  | { ok: true; couponId: string; code: string; discount: number }
  | { ok: false; error: string };

/** Checks a coupon against a subtotal. Does not consume it. */
export async function evaluateCoupon(
  rawCode: string,
  subtotal: number | null,
  now = new Date(),
): Promise<CouponResult> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { ok: false, error: "Enter a coupon code." };
  if (subtotal === null) {
    return { ok: false, error: "Coupons cannot be applied until this station has a price." };
  }

  const coupon = await db.coupon.findUnique({ where: { code } });
  if (!coupon || !coupon.isActive) return { ok: false, error: "That coupon code is not valid." };
  if (coupon.startsAt && coupon.startsAt > now) return { ok: false, error: "That coupon is not active yet." };
  if (coupon.endsAt && coupon.endsAt < now) return { ok: false, error: "That coupon has expired." };
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    return { ok: false, error: "That coupon has been fully used." };
  }
  if (coupon.minAmount !== null && subtotal < Number(coupon.minAmount)) {
    return { ok: false, error: `That coupon needs a booking of at least ₹${Number(coupon.minAmount)}.` };
  }

  let discount =
    coupon.type === "PERCENT" ? (subtotal * Number(coupon.value)) / 100 : Number(coupon.value);
  if (coupon.maxDiscount !== null) discount = Math.min(discount, Number(coupon.maxDiscount));
  discount = round2(Math.min(discount, subtotal));

  return { ok: true, couponId: coupon.id, code: coupon.code, discount };
}

/**
 * Creates a booking. The price is always calculated here from the station's
 * current rates. Overlaps are checked first for a friendly message, and the
 * database constraint is the final guard against two people racing for a slot.
 */
export async function createBooking(input: CreateBookingInput) {
  const station = await db.gamingStation.findUnique({ where: { id: input.stationId } });
  if (!station || station.status === "DISABLED") throw new BookingError("That station is not available.");
  if (station.status === "MAINTENANCE") throw new BookingError("That station is under maintenance.");
  if (!station.isBookableOnline && !input.allowOfflineStation) {
    throw new BookingError("That station cannot be booked online.");
  }
  if (input.players < 1 || input.players > station.capacity) {
    throw new BookingError(`This station takes up to ${station.capacity} players.`);
  }
  if (input.gameId) {
    const game = await db.game.findUnique({ where: { id: input.gameId }, select: { id: true } });
    if (!game) throw new BookingError("That game is no longer in the catalogue.");
  }

  const endAt = new Date(input.startAt.getTime() + input.durationMinutes * 60_000);
  if (await hasOverlap(station.id, input.startAt, endAt)) throw new BookingError(OVERLAP_MESSAGE);

  const rates = {
    hourlyRate: station.hourlyRate === null ? null : Number(station.hourlyRate),
    extraPlayerRate: station.extraPlayerRate === null ? null : Number(station.extraPlayerRate),
    includedPlayers: station.includedPlayers,
  };
  const price = quote(rates, input.players, input.durationMinutes);

  let couponId: string | null = null;
  let discount = 0;
  if (input.couponCode?.trim()) {
    const coupon = await evaluateCoupon(input.couponCode, price.subtotal);
    if (!coupon.ok) throw new BookingError(coupon.error);
    couponId = coupon.couponId;
    discount = coupon.discount;
  }
  const total = price.subtotal === null ? null : round2(price.subtotal - discount);

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const booking = await db.$transaction(async (tx) => {
        if (couponId) {
          // Atomic claim: two people cannot both take the last use of a coupon.
          const claimed = await tx.$executeRaw`
            UPDATE "Coupon" SET "usedCount" = "usedCount" + 1
            WHERE "id" = ${couponId} AND ("usageLimit" IS NULL OR "usedCount" < "usageLimit")`;
          if (claimed === 0) throw new BookingError("That coupon has been fully used.");
        }
        return tx.booking.create({
        data: {
          reference: newReference(),
          locationId: station.locationId,
          stationId: station.id,
          userId: input.userId ?? null,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          customerEmail: input.customerEmail || null,
          phoneVerified: input.phoneVerified,
          startAt: input.startAt,
          endAt,
          durationMinutes: input.durationMinutes,
          players: input.players,
          status: input.status,
          source: input.source,
          gameId: input.gameId || null,
          notes: input.notes || null,
          hourlyRate: rates.hourlyRate,
          extraPlayerRate: rates.extraPlayerRate,
          subtotal: price.subtotal,
          discount,
          total,
          couponId,
          createdById: input.createdById ?? null,
          participants: { create: [{ name: input.customerName, phone: input.customerPhone, userId: input.userId ?? null }] },
        },
        });
      });
      await audit({
        actorId: input.createdById ?? input.userId ?? null,
        action: "booking.create",
        entityType: "Booking",
        entityId: booking.id,
        metadata: { reference: booking.reference, source: input.source },
      });
      return booking;
    } catch (error) {
      if (isOverlapError(error)) throw new BookingError(OVERLAP_MESSAGE);
      // A reference collision is astronomically unlikely; retry with a new one.
      if ((error as { code?: string }).code === "P2002") continue;
      throw error;
    }
  }
  throw new BookingError("Could not create the booking. Please try again.");
}

async function loadBooking(id: string) {
  const booking = await db.booking.findUnique({ where: { id }, include: { station: true } });
  if (!booking) throw new BookingError("Booking not found.");
  return booking;
}

function assertStatus(current: BookingStatus, allowed: BookingStatus[], action: string) {
  if (!allowed.includes(current)) {
    throw new BookingError(`A ${current.toLowerCase().replace("_", " ")} booking cannot be ${action}.`);
  }
}

export async function confirmBooking(id: string, actorId: string) {
  const booking = await loadBooking(id);
  assertStatus(booking.status, ["PENDING"], "confirmed");
  await db.booking.update({ where: { id }, data: { status: "CONFIRMED" } });
  await audit({ actorId, action: "booking.confirm", entityType: "Booking", entityId: id });
}

export async function cancelBooking(id: string, actorId: string | null, reason?: string) {
  const booking = await loadBooking(id);
  assertStatus(booking.status, ["PENDING", "CONFIRMED", "CHECKED_IN"], "cancelled");
  await db.booking.update({
    where: { id },
    data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason || null },
  });
  await audit({ actorId, action: "booking.cancel", entityType: "Booking", entityId: id, metadata: { reason: reason ?? null } });
}

export async function markNoShow(id: string, actorId: string) {
  const booking = await loadBooking(id);
  assertStatus(booking.status, ["PENDING", "CONFIRMED"], "marked as a no-show");
  await db.booking.update({ where: { id }, data: { status: "NO_SHOW" } });
  await audit({ actorId, action: "booking.no_show", entityType: "Booking", entityId: id });
}

export async function checkInBooking(id: string, actorId: string) {
  const booking = await loadBooking(id);
  assertStatus(booking.status, ["PENDING", "CONFIRMED"], "checked in");
  await db.$transaction([
    db.booking.update({ where: { id }, data: { status: "CHECKED_IN" } }),
    db.checkIn.upsert({
      where: { bookingId: id },
      create: { bookingId: id, checkedInById: actorId },
      update: { checkedInAt: new Date(), checkedInById: actorId },
    }),
  ]);
  await audit({ actorId, action: "booking.check_in", entityType: "Booking", entityId: id });
}

export async function startSession(id: string, actorId: string) {
  const booking = await loadBooking(id);
  assertStatus(booking.status, ["PENDING", "CONFIRMED", "CHECKED_IN"], "started");

  const running = await db.booking.findFirst({
    where: { stationId: booking.stationId, status: "IN_PROGRESS" },
    select: { reference: true },
  });
  if (running) {
    throw new BookingError(
      `${booking.station.name} still has a session running (${running.reference}). End it first.`,
    );
  }

  await db.$transaction([
    db.booking.update({ where: { id }, data: { status: "IN_PROGRESS", actualStartAt: new Date() } }),
    db.sessionLog.create({
      data: { bookingId: id, stationId: booking.stationId, event: "STARTED", actorId },
    }),
  ]);
  await audit({ actorId, action: "session.start", entityType: "Booking", entityId: id });
}

export async function endSession(id: string, actorId: string) {
  const booking = await loadBooking(id);
  assertStatus(booking.status, ["IN_PROGRESS"], "ended");
  await db.$transaction([
    db.booking.update({ where: { id }, data: { status: "COMPLETED", actualEndAt: new Date() } }),
    db.sessionLog.create({
      data: { bookingId: id, stationId: booking.stationId, event: "ENDED", actorId },
    }),
  ]);
  await audit({ actorId, action: "session.end", entityType: "Booking", entityId: id });
}

function priceFor(
  booking: { hourlyRate: unknown; extraPlayerRate: unknown; discount: unknown; players: number },
  includedPlayers: number,
  durationMinutes: number,
) {
  const price = quote(
    {
      hourlyRate: booking.hourlyRate === null ? null : Number(booking.hourlyRate),
      extraPlayerRate: booking.extraPlayerRate === null ? null : Number(booking.extraPlayerRate),
      includedPlayers,
    },
    booking.players,
    durationMinutes,
  );
  const total =
    price.subtotal === null ? null : Math.max(0, round2(price.subtotal - Number(booking.discount)));
  return { subtotal: price.subtotal, total };
}

/** Adds time to a booking. Fails if the station is booked by someone else straight after. */
export async function extendSession(id: string, minutes: number, actorId: string) {
  const booking = await loadBooking(id);
  assertStatus(booking.status, ["CONFIRMED", "CHECKED_IN", "IN_PROGRESS"], "extended");

  const endAt = new Date(booking.endAt.getTime() + minutes * 60_000);
  const durationMinutes = booking.durationMinutes + minutes;
  const price = priceFor(booking, booking.station.includedPlayers, durationMinutes);

  try {
    await db.$transaction([
      db.booking.update({ where: { id }, data: { endAt, durationMinutes, ...price } }),
      db.sessionLog.create({
        data: { bookingId: id, stationId: booking.stationId, event: "EXTENDED", minutes, actorId },
      }),
    ]);
  } catch (error) {
    if (isOverlapError(error)) {
      throw new BookingError("The station is booked straight after this session, so it cannot be extended that far.");
    }
    throw error;
  }
  await audit({ actorId, action: "session.extend", entityType: "Booking", entityId: id, metadata: { minutes } });
}

/** Moves a booking to another time and/or station, re-pricing it at the new station's rates. */
export async function rescheduleBooking(
  id: string,
  change: { stationId: string; dateStr: string; startMinutes: number; durationMinutes: number; timezone: string },
  actorId: string,
) {
  const booking = await loadBooking(id);
  assertStatus(booking.status, ["PENDING", "CONFIRMED", "CHECKED_IN"], "rescheduled");

  const station = await db.gamingStation.findUnique({ where: { id: change.stationId } });
  if (!station || station.status !== "AVAILABLE") throw new BookingError("That station is not available.");
  if (booking.players > station.capacity) {
    throw new BookingError(`${station.name} takes up to ${station.capacity} players.`);
  }

  const startAt = zonedToUtc(change.dateStr, change.startMinutes, change.timezone);
  const endAt = new Date(startAt.getTime() + change.durationMinutes * 60_000);
  if (await hasOverlap(station.id, startAt, endAt, id)) {
    throw new BookingError("That station is already booked at that time.");
  }

  const rates = {
    hourlyRate: station.hourlyRate === null ? null : Number(station.hourlyRate),
    extraPlayerRate: station.extraPlayerRate === null ? null : Number(station.extraPlayerRate),
  };
  const price = priceFor(
    { ...rates, discount: booking.discount, players: booking.players },
    station.includedPlayers,
    change.durationMinutes,
  );

  try {
    await db.booking.update({
      where: { id },
      data: {
        stationId: station.id,
        startAt,
        endAt,
        durationMinutes: change.durationMinutes,
        ...rates,
        ...price,
      },
    });
  } catch (error) {
    if (isOverlapError(error)) throw new BookingError("That station is already booked at that time.");
    throw error;
  }
  await audit({
    actorId,
    action: "booking.reschedule",
    entityType: "Booking",
    entityId: id,
    metadata: { from: booking.startAt.toISOString(), to: startAt.toISOString(), stationId: station.id },
  });
}

/** Records money taken at the counter. Online payments are not handled here. */
export async function recordPayment(
  id: string,
  payment: { amount: number; method: PaymentMethod; note?: string | null },
  actorId: string,
) {
  const booking = await loadBooking(id);
  if (payment.method === "RAZORPAY") {
    throw new BookingError("Razorpay payments are recorded automatically once the gateway is connected.");
  }
  const created = await db.payment.create({
    data: {
      bookingId: booking.id,
      amount: payment.amount,
      method: payment.method,
      status: "PAID",
      paidAt: new Date(),
      note: payment.note || null,
      recordedById: actorId,
    },
  });
  await audit({
    actorId,
    action: "payment.record",
    entityType: "Payment",
    entityId: created.id,
    metadata: { bookingId: booking.id, amount: payment.amount, method: payment.method },
  });
}
