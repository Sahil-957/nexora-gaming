/**
 * Integration test for the booking engine against the real database.
 * Creates its own station and bookings and removes them afterwards.
 *
 *   npm run test:booking        (the database must be running and seeded)
 */
import "dotenv/config";
import { db } from "@/lib/db";
import {
  BookingError,
  cancelBooking,
  checkInBooking,
  createBooking,
  endSession,
  extendSession,
  isOverlapError,
  recordPayment,
  rescheduleBooking,
  startSession,
} from "@/server/services/bookings";
import { addDays, todayStr, zonedToUtc } from "@/lib/time";

const TZ = "Asia/Kolkata";
let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, detail = "") {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name} ${detail}`);
  }
}

async function expectBookingError(name: string, run: () => Promise<unknown>) {
  try {
    await run();
    check(name, false, "(no error thrown)");
  } catch (error) {
    check(name, error instanceof BookingError, `(${String(error)})`);
  }
}

async function main() {
  const location = await db.location.findFirstOrThrow({ where: { isPrimary: true } });
  const admin = await db.user.findFirstOrThrow({ where: { role: { key: "ADMIN" } } });
  const slug = `test-station-${Date.now()}`;
  const station = await db.gamingStation.create({
    data: { locationId: location.id, name: "Test Station", slug, capacity: 4, includedPlayers: 2, hourlyRate: 200, extraPlayerRate: 50 },
  });
  const other = await db.gamingStation.create({
    data: { locationId: location.id, name: "Test Station B", slug: `${slug}-b`, capacity: 2, hourlyRate: 100 },
  });

  const day = addDays(todayStr(TZ), 3);
  const at = (minutes: number) => zonedToUtc(day, minutes, TZ);
  const base = {
    stationId: station.id,
    players: 2,
    customerName: "Test Customer",
    customerPhone: "+919999900000",
    phoneVerified: true,
    source: "ONLINE" as const,
    status: "CONFIRMED" as const,
  };

  try {
    console.log("\nBooking creation and pricing");
    const a = await createBooking({ ...base, startAt: at(12 * 60), durationMinutes: 60, players: 3 });
    check("booking is stored with a reference", /^NX-[2-9A-Z]{6}$/.test(a.reference));
    check("price = 200/h + one extra player at 50/h", Number(a.total) === 250, `(got ${a.total})`);
    check("end time is start + duration", a.endAt.getTime() - a.startAt.getTime() === 3_600_000);

    console.log("\nDouble-booking prevention");
    await expectBookingError("service rejects an identical slot", () =>
      createBooking({ ...base, startAt: at(12 * 60), durationMinutes: 60 }));
    await expectBookingError("service rejects a partial overlap", () =>
      createBooking({ ...base, startAt: at(12 * 60 + 30), durationMinutes: 60 }));

    let dbRejected = false;
    try {
      await db.booking.create({
        data: {
          reference: `NX-T${Date.now().toString(36).toUpperCase().slice(-5)}`,
          locationId: location.id, stationId: station.id, customerName: "Raw", customerPhone: "+919999900001",
          startAt: at(12 * 60 + 15), endAt: at(13 * 60 + 15), durationMinutes: 60,
        },
      });
    } catch (error) {
      dbRejected = isOverlapError(error);
      if (!dbRejected) console.log("    unexpected error:", error);
    }
    check("database constraint rejects a direct overlapping insert", dbRejected);

    const adjacent = await createBooking({ ...base, startAt: at(13 * 60), durationMinutes: 60 });
    check("back-to-back booking (13:00 after 12:00–13:00) is allowed", Boolean(adjacent.id));

    const race = await Promise.allSettled(
      Array.from({ length: 8 }, (_, i) =>
        createBooking({ ...base, customerPhone: `+91999990001${i}`, startAt: at(16 * 60), durationMinutes: 60 })),
    );
    const winners = race.filter((r) => r.status === "fulfilled").length;
    check("8 simultaneous requests for one slot → exactly 1 succeeds", winners === 1, `(got ${winners})`);
    check(
      "the 7 losers get a friendly error",
      race.filter((r) => r.status === "rejected" && r.reason instanceof BookingError).length === 7,
    );

    const sameTimeOther = await createBooking({ ...base, stationId: other.id, startAt: at(12 * 60), durationMinutes: 60 });
    check("same time on a different station is allowed", Boolean(sameTimeOther.id));

    console.log("\nCancel, reschedule, extend");
    await expectBookingError("extending into the next booking is refused", () => extendSession(a.id, 30, admin.id));
    await cancelBooking(adjacent.id, admin.id, "test");
    await extendSession(a.id, 30, admin.id);
    const extended = await db.booking.findUniqueOrThrow({ where: { id: a.id } });
    check("after the neighbour cancels, extension works and re-prices", extended.durationMinutes === 90 && Number(extended.total) === 375, `(got ${extended.durationMinutes} min, ${extended.total})`);

    const rebook = await createBooking({ ...base, startAt: at(13 * 60 + 30), durationMinutes: 30 });
    check("a cancelled slot can be booked again", Boolean(rebook.id));

    await expectBookingError("rescheduling onto a taken slot is refused", () =>
      rescheduleBooking(rebook.id, { stationId: station.id, dateStr: day, startMinutes: 12 * 60, durationMinutes: 60, timezone: TZ }, admin.id));
    await rescheduleBooking(rebook.id, { stationId: other.id, dateStr: day, startMinutes: 18 * 60, durationMinutes: 60, timezone: TZ }, admin.id);
    const moved = await db.booking.findUniqueOrThrow({ where: { id: rebook.id } });
    check("reschedule moves station and re-prices at the new rate", moved.stationId === other.id && Number(moved.total) === 100, `(got ${moved.total})`);

    console.log("\nSession lifecycle");
    await checkInBooking(a.id, admin.id);
    await startSession(a.id, admin.id);
    check("status is IN_PROGRESS after start", (await db.booking.findUniqueOrThrow({ where: { id: a.id } })).status === "IN_PROGRESS");
    await expectBookingError("a running session cannot be cancelled", () => cancelBooking(a.id, admin.id));
    const second = race.find((r) => r.status === "fulfilled") as PromiseFulfilledResult<{ id: string }>;
    await expectBookingError("a second session cannot start on an occupied station", () => startSession(second.value.id, admin.id));
    await recordPayment(a.id, { amount: 375, method: "UPI" }, admin.id);
    await endSession(a.id, admin.id);
    const done = await db.booking.findUniqueOrThrow({ where: { id: a.id }, include: { sessionLogs: true, payments: true, checkIn: true } });
    check("status is COMPLETED after end", done.status === "COMPLETED" && done.actualEndAt !== null);
    check("session log has STARTED, EXTENDED and ENDED", ["STARTED", "EXTENDED", "ENDED"].every((e) => done.sessionLogs.some((l) => l.event === e)));
    check("check-in and payment were recorded", done.checkIn !== null && done.payments.length === 1 && done.payments[0].status === "PAID");
    await expectBookingError("a completed session cannot be started again", () => startSession(a.id, admin.id));

    console.log("\nCoupons");
    const code = `T${Date.now().toString(36).toUpperCase()}`;
    await db.coupon.create({ data: { code, type: "PERCENT", value: 50, maxDiscount: 60, usageLimit: 1 } });
    const discounted = await createBooking({ ...base, startAt: at(21 * 60), durationMinutes: 60, couponCode: code.toLowerCase() });
    check("coupon: 50% of 200 capped at 60 → total 140", Number(discounted.discount) === 60 && Number(discounted.total) === 140, `(got ${discounted.discount} / ${discounted.total})`);
    await expectBookingError("a used-up coupon is refused", () => createBooking({ ...base, startAt: at(22 * 60), durationMinutes: 60, couponCode: code }));
    await expectBookingError("an unknown coupon is refused", () => createBooking({ ...base, startAt: at(22 * 60), durationMinutes: 60, couponCode: "NOPE" }));
    check("a refused coupon does not leave a booking behind", (await db.booking.count({ where: { stationId: station.id, startAt: at(22 * 60) } })) === 0);
    await db.booking.updateMany({ where: { couponId: { not: null }, stationId: station.id }, data: { couponId: null } });
    await db.coupon.delete({ where: { code } });

    console.log("\nValidation");
    await expectBookingError("too many players is refused", () => createBooking({ ...base, startAt: at(20 * 60), durationMinutes: 60, players: 9 }));
    await db.gamingStation.update({ where: { id: other.id }, data: { status: "MAINTENANCE" } });
    await expectBookingError("a station under maintenance is refused", () => createBooking({ ...base, stationId: other.id, startAt: at(20 * 60), durationMinutes: 60 }));
  } finally {
    const ids = [station.id, other.id];
    await db.auditLog.deleteMany({ where: { entityType: "Booking", entityId: { in: (await db.booking.findMany({ where: { stationId: { in: ids } }, select: { id: true } })).map((b) => b.id) } } });
    await db.booking.deleteMany({ where: { stationId: { in: ids } } });
    await db.gamingStation.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
