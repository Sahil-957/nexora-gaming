import "server-only";
import { db } from "@/lib/db";
import { dayRange, todayStr } from "@/lib/time";
import { listBookings } from "./booking-queries";

/** Live station board: what each station is doing right now. */
export async function getStationBoard(now = new Date()) {
  const stations = await db.gamingStation.findMany({
    where: { status: { not: "DISABLED" } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      bookings: {
        where: { status: "IN_PROGRESS" },
        select: { id: true, reference: true, customerName: true, endAt: true, players: true },
        take: 1,
      },
      _count: { select: { maintenance: { where: { status: { not: "RESOLVED" } } } } },
    },
  });

  return stations.map((s) => {
    const session = s.bookings[0] ?? null;
    return {
      id: s.id,
      name: s.name,
      type: s.type,
      capacity: s.capacity,
      status: s.status,
      /** AVAILABLE | OCCUPIED | MAINTENANCE */
      state: s.status === "MAINTENANCE" ? "MAINTENANCE" : session ? "OCCUPIED" : "AVAILABLE",
      session: session
        ? { ...session, overrunning: session.endAt.getTime() < now.getTime() }
        : null,
      openIssues: s._count.maintenance,
    };
  });
}

export type StationBoard = Awaited<ReturnType<typeof getStationBoard>>;

/** Everything on the admin overview, read straight from the database. */
export async function getOverview(timezone: string, now = new Date()) {
  const { start, end } = dayRange(todayStr(timezone, now), timezone);

  const [board, bookingsToday, revenue, upcoming, recentPayments, pendingCount, cancellationRequests, openMessages] =
    await Promise.all([
      getStationBoard(now),
      db.booking.count({
        where: { startAt: { gte: start, lt: end }, status: { notIn: ["CANCELLED", "NO_SHOW"] } },
      }),
      db.payment.aggregate({
        where: { status: "PAID", paidAt: { gte: start, lt: end } },
        _sum: { amount: true },
        _count: true,
      }),
      listBookings(
        { status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] }, endAt: { gt: now } },
        { take: 8, order: "asc" },
      ),
      db.payment.findMany({
        where: { status: "PAID" },
        orderBy: { paidAt: "desc" },
        take: 8,
        include: { booking: { select: { id: true, reference: true, customerName: true } } },
      }),
      db.booking.count({ where: { status: "PENDING", endAt: { gt: now } } }),
      db.booking.count({
        where: { cancellationRequestedAt: { not: null }, status: { in: ["PENDING", "CONFIRMED"] } },
      }),
      db.contactMessage.count({ where: { status: "NEW" } }),
    ]);

  return {
    board,
    bookingsToday,
    revenueToday: Number(revenue._sum.amount ?? 0),
    paymentsToday: revenue._count,
    activeSessions: board.filter((s) => s.session).length,
    availableStations: board.filter((s) => s.state === "AVAILABLE").length,
    occupiedStations: board.filter((s) => s.state === "OCCUPIED").length,
    maintenanceStations: board.filter((s) => s.state === "MAINTENANCE").length,
    upcoming,
    recentPayments: recentPayments.map((p) => ({
      id: p.id,
      amount: Number(p.amount),
      method: p.method,
      paidAt: p.paidAt,
      booking: p.booking,
    })),
    pendingCount,
    cancellationRequests,
    openMessages,
  };
}
