import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

export const CUSTOMERS_PAGE_SIZE = 25;

/**
 * A customer's bookings are those made while signed in, plus guest bookings
 * made with their OTP-verified phone number (the same rule the customer's own
 * account page uses).
 */
export function customerBookingsWhere(customer: { id: string; phone: string | null }): Prisma.BookingWhereInput {
  return customer.phone
    ? { OR: [{ userId: customer.id }, { customerPhone: customer.phone, phoneVerified: true }] }
    : { userId: customer.id };
}

export type CustomerRow = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  status: "ACTIVE" | "SUSPENDED";
  createdAt: Date;
  bookings: number;
  spent: number;
  lastBookingAt: Date | null;
};

/** One page of customers matching the search, with booking count, spend and last booking. */
export async function listCustomers(q: string, page: number) {
  const where: Prisma.UserWhereInput = {
    role: { key: "CUSTOMER" },
    ...(q
      ? {
          OR: [
            { profile: { fullName: { contains: q, mode: "insensitive" } } },
            { email: { contains: q, mode: "insensitive" } },
            // Phone search ignores spaces and a leading +91 / 0 typed by the admin.
            ...(q.replace(/\D/g, "").length >= 3 ? [{ phone: { contains: q.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "") } }] : []),
          ],
        }
      : {}),
  };

  const [total, users] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * CUSTOMERS_PAGE_SIZE,
      take: CUSTOMERS_PAGE_SIZE,
      select: {
        id: true,
        phone: true,
        email: true,
        status: true,
        createdAt: true,
        profile: { select: { fullName: true } },
      },
    }),
  ]);

  const ids = users.map((u) => u.id);
  const phones = users.map((u) => u.phone).filter((p): p is string => Boolean(p));
  const bookings = users.length
    ? await db.booking.findMany({
        where: { OR: [{ userId: { in: ids } }, { customerPhone: { in: phones }, phoneVerified: true }] },
        select: {
          userId: true,
          customerPhone: true,
          phoneVerified: true,
          startAt: true,
          payments: { where: { status: "PAID" }, select: { amount: true } },
        },
      })
    : [];

  const byPhone = new Map(users.filter((u) => u.phone).map((u) => [u.phone!, u.id]));
  const stats = new Map<string, { bookings: number; spent: number; last: Date | null }>();
  for (const booking of bookings) {
    const owner =
      booking.userId && ids.includes(booking.userId)
        ? booking.userId
        : booking.phoneVerified
          ? byPhone.get(booking.customerPhone)
          : undefined;
    if (!owner) continue;
    const entry = stats.get(owner) ?? { bookings: 0, spent: 0, last: null };
    entry.bookings += 1;
    entry.spent += booking.payments.reduce((sum, p) => sum + Number(p.amount), 0);
    if (!entry.last || booking.startAt > entry.last) entry.last = booking.startAt;
    stats.set(owner, entry);
  }

  const rows: CustomerRow[] = users.map((u) => ({
    id: u.id,
    name: u.profile?.fullName ?? "",
    phone: u.phone,
    email: u.email,
    status: u.status,
    createdAt: u.createdAt,
    bookings: stats.get(u.id)?.bookings ?? 0,
    spent: stats.get(u.id)?.spent ?? 0,
    lastBookingAt: stats.get(u.id)?.last ?? null,
  }));

  return { rows, total, pages: Math.max(1, Math.ceil(total / CUSTOMERS_PAGE_SIZE)) };
}
