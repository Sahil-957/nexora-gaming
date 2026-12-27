"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { fail, formValues, invalid, ok, type ActionState } from "@/lib/action-state";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/server/services/audit";

/** Adds or removes a game from the signed-in customer's favourites. */
export async function toggleFavourite(gameId: string): Promise<{ ok: boolean; favourite?: boolean; needsLogin?: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, needsLogin: true };
  if (typeof gameId !== "string" || !gameId) return { ok: false };

  const game = await db.game.findUnique({ where: { id: gameId }, select: { id: true } });
  if (!game) return { ok: false };

  const key = { userId_gameId: { userId: user.id, gameId } };
  const existing = await db.favouriteGame.findUnique({ where: key });
  if (existing) {
    await db.favouriteGame.delete({ where: key });
    return { ok: true, favourite: false };
  }
  await db.favouriteGame.create({ data: { userId: user.id, gameId } });
  return { ok: true, favourite: true };
}

const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name.").max(80),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(120)
    .refine((value) => value === "" || z.email().safeParse(value).success, "Enter a valid email address."),
});

export async function updateProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return fail("Please sign in again.");

  const parsed = profileSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { fullName, email } = parsed.data;

  if (email) {
    const taken = await db.user.findFirst({ where: { email, id: { not: user.id } }, select: { id: true } });
    if (taken) return fail("That email is already in use.", { email: ["That email is already in use."] });
  }

  await db.user.update({
    where: { id: user.id },
    data: {
      email: email || null,
      profile: { upsert: { create: { fullName }, update: { fullName } } },
    },
  });
  refresh();
  return ok("Profile saved.");
}

const cancelSchema = z.object({
  bookingId: z.string().min(1),
  note: z.string().trim().max(300).optional(),
});

/**
 * Customers ask for a cancellation; the venue decides. This keeps refunds and
 * late-cancellation rules in the owner's hands.
 */
export async function requestCancellation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return fail("Please sign in again.");

  const parsed = cancelSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalid(parsed.error);

  const booking = await db.booking.findUnique({ where: { id: parsed.data.bookingId } });
  const owns =
    booking &&
    (booking.userId === user.id ||
      (booking.phoneVerified && user.phone !== null && booking.customerPhone === user.phone));
  if (!booking || !owns) return fail("Booking not found.");
  if (!["PENDING", "CONFIRMED"].includes(booking.status)) {
    return fail("This booking can no longer be cancelled online. Please contact the venue.");
  }
  if (booking.cancellationRequestedAt) return fail("You have already asked to cancel this booking.");

  await db.booking.update({
    where: { id: booking.id },
    data: { cancellationRequestedAt: new Date(), cancellationRequestNote: parsed.data.note || null },
  });
  await audit({ actorId: user.id, action: "booking.cancel_request", entityType: "Booking", entityId: booking.id });
  refresh();
  return ok("Cancellation requested. The venue will confirm shortly.");
}
