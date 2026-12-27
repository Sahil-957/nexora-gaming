import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

/** Read models for bookings. Decimals are converted to numbers so results can cross to client components. */

const bookingInclude = {
  station: { select: { id: true, name: true, type: true } },
  game: { select: { id: true, title: true } },
  payments: { orderBy: { createdAt: "desc" as const } },
  checkIn: true,
} satisfies Prisma.BookingInclude;

type BookingRow = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

const num = (value: Prisma.Decimal | null) => (value === null ? null : Number(value));

export function toBookingView(b: BookingRow) {
  const paid = b.payments.filter((p) => p.status === "PAID").reduce((sum, p) => sum + Number(p.amount), 0);
  const total = num(b.total);
  return {
    id: b.id,
    reference: b.reference,
    status: b.status,
    source: b.source,
    station: b.station,
    game: b.game,
    customerName: b.customerName,
    customerPhone: b.customerPhone,
    customerEmail: b.customerEmail,
    phoneVerified: b.phoneVerified,
    userId: b.userId,
    startAt: b.startAt,
    endAt: b.endAt,
    durationMinutes: b.durationMinutes,
    players: b.players,
    notes: b.notes,
    hourlyRate: num(b.hourlyRate),
    subtotal: num(b.subtotal),
    discount: Number(b.discount),
    total,
    paid,
    balance: total === null ? null : Math.max(0, Math.round((total - paid) * 100) / 100),
    actualStartAt: b.actualStartAt,
    actualEndAt: b.actualEndAt,
    cancelledAt: b.cancelledAt,
    cancelReason: b.cancelReason,
    cancellationRequestedAt: b.cancellationRequestedAt,
    cancellationRequestNote: b.cancellationRequestNote,
    checkedInAt: b.checkIn?.checkedInAt ?? null,
    createdAt: b.createdAt,
    payments: b.payments.map((p) => ({
      id: p.id,
      amount: Number(p.amount),
      method: p.method,
      status: p.status,
      paidAt: p.paidAt,
      note: p.note,
    })),
  };
}

export type BookingView = ReturnType<typeof toBookingView>;

export async function getBookingByReference(reference: string) {
  const booking = await db.booking.findUnique({ where: { reference }, include: bookingInclude });
  return booking ? toBookingView(booking) : null;
}

export async function getBookingById(id: string) {
  const booking = await db.booking.findUnique({ where: { id }, include: bookingInclude });
  return booking ? toBookingView(booking) : null;
}

export async function listBookings(where: Prisma.BookingWhereInput, options: { take?: number; skip?: number; order?: "asc" | "desc" } = {}) {
  const bookings = await db.booking.findMany({
    where,
    include: bookingInclude,
    orderBy: { startAt: options.order ?? "asc" },
    take: options.take,
    skip: options.skip,
  });
  return bookings.map(toBookingView);
}

/** Bookings that belong to a customer: made while signed in, or made as a guest with their verified number. */
export function ownedBy(user: { id: string; phone: string | null }): Prisma.BookingWhereInput {
  return {
    OR: [
      { userId: user.id },
      ...(user.phone ? [{ customerPhone: user.phone, phoneVerified: true }] : []),
    ],
  };
}
