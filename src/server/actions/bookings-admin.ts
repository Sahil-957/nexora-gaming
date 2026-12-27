"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { fail, formValues, invalid, ok, type ActionState } from "@/lib/action-state";
import { assertPermission, AuthorizationError, type CurrentUser } from "@/lib/auth/session";
import type { PermissionKey } from "@/lib/auth/permissions";
import { normalisePhone } from "@/lib/format";
import { inputToMinutes, isDateStr, zonedToUtc } from "@/lib/time";
import { audit } from "@/server/services/audit";
import { getSite } from "@/server/services/site";
import {
  BookingError,
  cancelBooking,
  checkInBooking,
  confirmBooking,
  createBooking,
  endSession,
  extendSession,
  markNoShow,
  recordPayment,
  rescheduleBooking,
  startSession,
} from "@/server/services/bookings";

/** Runs a permission-checked mutation and turns known errors into form messages. */
async function run(
  permission: PermissionKey,
  work: (user: CurrentUser) => Promise<string | void>,
  successMessage: string,
): Promise<ActionState> {
  try {
    const user = await assertPermission(permission);
    const message = await work(user);
    refresh();
    return ok(message || successMessage);
  } catch (error) {
    if (error instanceof BookingError || error instanceof AuthorizationError) return fail(error.message);
    console.error("[bookings-admin]", error);
    return fail("Something went wrong. Please try again.");
  }
}

const idOf = (formData: FormData) => {
  const id = formData.get("bookingId");
  if (typeof id !== "string" || !id) throw new BookingError("Booking not found.");
  return id;
};

export async function confirmBookingAction(_prev: ActionState, formData: FormData) {
  return run("bookings.manage", (user) => confirmBooking(idOf(formData), user.id), "Booking confirmed.");
}

export async function cancelBookingAction(_prev: ActionState, formData: FormData) {
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);
  return run("bookings.manage", (user) => cancelBooking(idOf(formData), user.id, reason), "Booking cancelled.");
}

export async function declineCancellationAction(_prev: ActionState, formData: FormData) {
  return run(
    "bookings.manage",
    async (user) => {
      const id = idOf(formData);
      await db.booking.update({
        where: { id },
        data: { cancellationRequestedAt: null, cancellationRequestNote: null },
      });
      await audit({ actorId: user.id, action: "booking.cancel_request_declined", entityType: "Booking", entityId: id });
    },
    "Cancellation request declined. The booking stands.",
  );
}

export async function noShowAction(_prev: ActionState, formData: FormData) {
  return run("bookings.manage", (user) => markNoShow(idOf(formData), user.id), "Marked as a no-show.");
}

export async function checkInAction(_prev: ActionState, formData: FormData) {
  return run("sessions.manage", (user) => checkInBooking(idOf(formData), user.id), "Customer checked in.");
}

export async function startSessionAction(_prev: ActionState, formData: FormData) {
  return run("sessions.manage", (user) => startSession(idOf(formData), user.id), "Session started.");
}

export async function endSessionAction(_prev: ActionState, formData: FormData) {
  return run("sessions.manage", (user) => endSession(idOf(formData), user.id), "Session ended.");
}

export async function extendSessionAction(_prev: ActionState, formData: FormData) {
  const minutes = Number(formData.get("minutes"));
  if (![15, 30, 60, 90, 120].includes(minutes)) return fail("Choose how long to extend by.");
  return run("sessions.manage", (user) => extendSession(idOf(formData), minutes, user.id), `Extended by ${minutes} minutes.`);
}

const rescheduleSchema = z.object({
  bookingId: z.string().min(1),
  stationId: z.string().min(1, "Choose a station."),
  date: z.string().refine(isDateStr, "Choose a date."),
  time: z.string().refine((value) => inputToMinutes(value) !== null, "Choose a start time."),
  durationMinutes: z.coerce.number().int().min(15, "At least 15 minutes.").max(12 * 60).multipleOf(15, "Use 15-minute steps."),
});

export async function rescheduleAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = rescheduleSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { bookingId, stationId, date, time, durationMinutes } = parsed.data;
  const site = await getSite();
  return run(
    "bookings.manage",
    (user) =>
      rescheduleBooking(
        bookingId,
        { stationId, dateStr: date, startMinutes: inputToMinutes(time)!, durationMinutes, timezone: site.location.timezone },
        user.id,
      ),
    "Booking rescheduled.",
  );
}

const paymentSchema = z.object({
  bookingId: z.string().min(1),
  amount: z.coerce.number("Enter an amount.").positive("Enter an amount above zero.").max(1_000_000).multipleOf(0.01, "Use at most two decimals."),
  method: z.enum(["CASH", "UPI", "CARD", "OTHER"], "Choose a payment method."),
  note: z.string().trim().max(200).optional(),
});

export async function recordPaymentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = paymentSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { bookingId, amount, method, note } = parsed.data;
  return run("payments.record", (user) => recordPayment(bookingId, { amount, method, note }, user.id), "Payment recorded.");
}

const walkInSchema = z
  .object({
    stationId: z.string().min(1, "Choose a station."),
    customerName: z.string().trim().min(2, "Enter the customer's name.").max(80),
    customerPhone: z.string().trim().max(20),
    players: z.coerce.number().int().min(1, "At least one player.").max(20),
    durationMinutes: z.coerce.number().int().min(15).max(12 * 60).multipleOf(15),
    when: z.enum(["now", "later"]),
    date: z.string().optional(),
    time: z.string().optional(),
    gameId: z.string().optional(),
    notes: z.string().trim().max(300).optional(),
    returnTo: z.enum(["admin", "staff"]).default("admin"),
  })
  .superRefine((value, ctx) => {
    if (value.customerPhone && !normalisePhone(value.customerPhone)) {
      ctx.addIssue({ code: "custom", path: ["customerPhone"], message: "Enter a valid 10-digit mobile number, or leave it blank." });
    }
    if (value.when === "later") {
      if (!value.date || !isDateStr(value.date)) ctx.addIssue({ code: "custom", path: ["date"], message: "Choose a date." });
      if (!value.time || inputToMinutes(value.time) === null) ctx.addIssue({ code: "custom", path: ["time"], message: "Choose a time." });
    }
  });

/** Registers a walk-in. "Now" also checks the customer in and starts the session. */
export async function createWalkInAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = walkInSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalid(parsed.error);
  const data = parsed.data;

  let bookingId: string;
  let reference: string;
  try {
    const user = await assertPermission("walkins.create");
    const site = await getSite();
    const startNow = data.when === "now";

    let startAt: Date;
    if (startNow) {
      startAt = new Date(Math.floor(Date.now() / 60_000) * 60_000);
      const running = await db.booking.findFirst({
        where: { stationId: data.stationId, status: "IN_PROGRESS" },
        select: { reference: true },
      });
      if (running) throw new BookingError(`That station still has a session running (${running.reference}). End it first.`);
    } else {
      startAt = zonedToUtc(data.date!, inputToMinutes(data.time!)!, site.location.timezone);
      if (startAt.getTime() < Date.now() - 5 * 60_000) throw new BookingError("That start time has already passed.");
    }

    const phone = data.customerPhone ? normalisePhone(data.customerPhone)! : "";
    const customer = phone ? await db.user.findUnique({ where: { phone }, select: { id: true } }) : null;

    const booking = await createBooking({
      stationId: data.stationId,
      startAt,
      durationMinutes: data.durationMinutes,
      players: data.players,
      customerName: data.customerName,
      customerPhone: phone,
      gameId: data.gameId || null,
      notes: data.notes || null,
      userId: customer?.id ?? null,
      phoneVerified: false,
      source: "WALK_IN",
      status: "CONFIRMED",
      createdById: user.id,
      allowOfflineStation: true,
    });
    bookingId = booking.id;
    reference = booking.reference;

    if (startNow && user.permissions.includes("sessions.manage")) {
      await checkInBooking(booking.id, user.id);
      await startSession(booking.id, user.id);
    }
  } catch (error) {
    if (error instanceof BookingError || error instanceof AuthorizationError) return fail(error.message);
    console.error("[walk-in]", error);
    return fail("Something went wrong. Please try again.");
  }

  if (data.returnTo === "admin") redirect(`/admin/bookings/${bookingId}`);
  refresh();
  return ok(`Walk-in registered (${reference}).`);
}

const problemSchema = z.object({
  stationId: z.string().min(1, "Choose a station."),
  title: z.string().trim().min(3, "Describe the problem in a few words.").max(120),
  description: z.string().trim().max(1000).optional(),
  severity: z.enum(["LOW", "MEDIUM", "HIGH"]),
});

/** Staff report a console or station problem. Admins decide whether to take the station offline. */
export async function reportProblemAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = problemSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { stationId, title, description, severity } = parsed.data;

  return run(
    "maintenance.report",
    async (user) => {
      const station = await db.gamingStation.findUnique({ where: { id: stationId }, select: { id: true } });
      if (!station) throw new BookingError("Station not found.");
      const record = await db.maintenanceRecord.create({
        data: { stationId, title, description: description || null, severity, reportedById: user.id },
      });
      await audit({ actorId: user.id, action: "maintenance.report", entityType: "MaintenanceRecord", entityId: record.id });
    },
    "Problem reported. An administrator will follow up.",
  );
}
