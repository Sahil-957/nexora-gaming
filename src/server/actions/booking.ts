"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { normalisePhone } from "@/lib/format";
import { isDateStr, zonedToUtc } from "@/lib/time";
import { quote } from "@/lib/pricing";
import { sendOtp, verifyOtp } from "@/lib/auth/otp";
import { getCurrentUser } from "@/lib/auth/session";
import { getSite } from "@/server/services/site";
import { checkPublicBookingRules, ACTIVE_BOOKING_STATUSES } from "@/server/services/availability";
import { BookingError, createBooking, evaluateCoupon } from "@/server/services/bookings";

const MAX_ACTIVE_ONLINE_BOOKINGS_PER_PHONE = 4;

/** Sends a verification code so a guest can prove the phone number is theirs. */
export async function sendBookingOtp(
  rawPhone: string,
): Promise<{ ok: true; devCode: string | null } | { ok: false; error: string }> {
  const phone = typeof rawPhone === "string" ? normalisePhone(rawPhone) : null;
  if (!phone) return { ok: false, error: "Enter a valid 10-digit mobile number." };
  const sent = await sendOtp(phone, "BOOKING");
  if (!sent.ok) return sent;
  return { ok: true, devCode: sent.devCode ?? null };
}

const quoteSchema = z.object({
  stationId: z.string().min(1),
  players: z.number().int().min(1).max(20),
  durationMinutes: z.number().int().min(15).max(24 * 60),
  couponCode: z.string().trim().max(40),
});

/** Price preview for a coupon. The real discount is recalculated when booking. */
export async function previewCoupon(
  input: z.input<typeof quoteSchema>,
): Promise<{ ok: true; code: string; discount: number } | { ok: false; error: string }> {
  const parsed = quoteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter a coupon code." };
  const { stationId, players, durationMinutes, couponCode } = parsed.data;

  const station = await db.gamingStation.findUnique({ where: { id: stationId } });
  if (!station) return { ok: false, error: "Choose a station first." };

  const price = quote(
    {
      hourlyRate: station.hourlyRate === null ? null : Number(station.hourlyRate),
      extraPlayerRate: station.extraPlayerRate === null ? null : Number(station.extraPlayerRate),
      includedPlayers: station.includedPlayers,
    },
    players,
    durationMinutes,
  );
  const result = await evaluateCoupon(couponCode, price.subtotal);
  return result.ok ? { ok: true, code: result.code, discount: result.discount } : result;
}

const bookingSchema = z.object({
  stationId: z.string().min(1, "Choose a station."),
  date: z.string().refine(isDateStr, "Choose a date."),
  startMinutes: z.number().int().min(0).max(2880),
  durationMinutes: z.number().int().min(15).max(24 * 60),
  players: z.number().int().min(1, "At least one player.").max(20),
  name: z.string().trim().min(2, "Enter your name.").max(80),
  phone: z.string().trim(),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(120)
    .refine((value) => value === "" || z.email().safeParse(value).success, "Enter a valid email address."),
  gameId: z.string().max(60).optional().nullable(),
  notes: z.string().trim().max(300, "Keep notes under 300 characters.").optional(),
  otp: z.string().trim().optional(),
  couponCode: z.string().trim().max(40).optional(),
});

export type CreateBookingResult =
  | { ok: true; reference: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * Public booking. Everything that matters is decided here on the server:
 * opening hours, slot rules, phone verification, price and overlap.
 */
export async function createOnlineBooking(
  input: z.input<typeof bookingSchema>,
): Promise<CreateBookingResult> {
  const parsed = bookingSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { ok: false, error: "Please check the highlighted fields.", fieldErrors };
  }
  const data = parsed.data;

  const site = await getSite();
  if (!site.settings.onlineBookingEnabled) {
    return { ok: false, error: "Online booking is paused right now. Please contact the venue." };
  }

  const ruleError = checkPublicBookingRules(site, data.date, data.startMinutes, data.durationMinutes);
  if (ruleError) return { ok: false, error: ruleError };

  const sessionUser = await getCurrentUser();
  const customer = sessionUser?.role === "CUSTOMER" ? sessionUser : null;

  let phone: string;
  let userId: string | null = null;
  let phoneVerified = false;

  if (customer?.phone) {
    // Signed-in customers already proved their number when they signed in.
    phone = customer.phone;
    userId = customer.id;
    phoneVerified = true;
  } else {
    const normalised = normalisePhone(data.phone);
    if (!normalised) {
      return {
        ok: false,
        error: "Please check the highlighted fields.",
        fieldErrors: { phone: "Enter a valid 10-digit mobile number." },
      };
    }
    phone = normalised;

    if (site.settings.requireOtpForGuests) {
      if (!data.otp || !/^\d{6}$/.test(data.otp)) {
        return { ok: false, error: "Enter the 6-digit code we sent to your phone.", fieldErrors: { otp: "Enter the 6-digit code." } };
      }
      const verified = await verifyOtp(phone, "BOOKING", data.otp);
      if (!verified.ok) return { ok: false, error: verified.error, fieldErrors: { otp: verified.error } };
      phoneVerified = true;

      // The guest proved they own this number, so attach the booking to their account if one exists.
      const existing = await db.user.findUnique({ where: { phone }, select: { id: true, status: true } });
      if (existing?.status === "SUSPENDED") {
        return { ok: false, error: "This number cannot make bookings. Please contact the venue." };
      }
      userId = existing?.id ?? null;
    }
  }

  const activeForPhone = await db.booking.count({
    where: {
      customerPhone: phone,
      source: "ONLINE",
      status: { in: [...ACTIVE_BOOKING_STATUSES] },
      endAt: { gt: new Date() },
    },
  });
  if (activeForPhone >= MAX_ACTIVE_ONLINE_BOOKINGS_PER_PHONE) {
    return {
      ok: false,
      error: "You already have several upcoming bookings. Please contact the venue to add more.",
    };
  }

  try {
    const booking = await createBooking({
      stationId: data.stationId,
      startAt: zonedToUtc(data.date, data.startMinutes, site.location.timezone),
      durationMinutes: data.durationMinutes,
      players: data.players,
      customerName: data.name,
      customerPhone: phone,
      customerEmail: data.email || customer?.email || null,
      gameId: data.gameId || null,
      notes: data.notes || null,
      userId,
      phoneVerified,
      source: "ONLINE",
      // An unverified number needs the venue to confirm before the slot is final.
      status: phoneVerified ? "CONFIRMED" : "PENDING",
      couponCode: data.couponCode || null,
    });
    return { ok: true, reference: booking.reference };
  } catch (error) {
    if (error instanceof BookingError) return { ok: false, error: error.message };
    console.error("[booking] create failed", error);
    return { ok: false, error: "Something went wrong while saving your booking. Please try again." };
  }
}
