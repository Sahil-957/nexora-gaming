/**
 * Integration test for the reports against the real database.
 * Writes a small, known set of bookings and payments into March 2019 (a week
 * no real data can be in), checks every reported figure, then removes them.
 *
 *   npm run test:reports        (the database must be running and seeded)
 */
import "dotenv/config";
import { db } from "@/lib/db";
import { zonedToUtc } from "@/lib/time";
import { bucketFor, getReport, resolveRange, toCsv } from "@/server/services/reports";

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

const eq = (name: string, actual: unknown, expected: unknown) =>
  check(name, JSON.stringify(actual) === JSON.stringify(expected), `(expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);

const PHONE = { a: "+919000000001", b: "+919000000002", c: "+919000000003" };
const REF_PREFIX = "NX-RPT";

async function cleanup() {
  await db.booking.deleteMany({ where: { reference: { startsWith: REF_PREFIX } } });
  await db.gamingStation.deleteMany({ where: { slug: "report-test-station" } });
}

async function main() {
  await cleanup();
  const location = await db.location.findFirstOrThrow({
    where: { isPrimary: true },
    include: { operatingHours: true },
  });
  const tz = location.timezone;
  const site = { location: { id: location.id, timezone: tz }, hours: location.operatingHours };
  const station = await db.gamingStation.create({
    data: { locationId: location.id, name: "Report Test Station", slug: "report-test-station", status: "DISABLED" },
  });

  let counter = 0;
  const booking = (
    date: string,
    minutes: number,
    durationMinutes: number,
    extra: { status: "COMPLETED" | "CANCELLED" | "NO_SHOW"; total: number | null; phone: string; source?: "ONLINE" | "WALK_IN" | "ADMIN"; name?: string },
  ) => {
    const startAt = zonedToUtc(date, minutes, tz);
    return db.booking.create({
      data: {
        reference: `${REF_PREFIX}${++counter}`,
        locationId: location.id,
        stationId: station.id,
        customerName: extra.name ?? `Report Tester ${extra.phone.slice(-1)}`,
        customerPhone: extra.phone,
        startAt,
        endAt: new Date(startAt.getTime() + durationMinutes * 60_000),
        durationMinutes,
        status: extra.status,
        source: extra.source ?? "ONLINE",
        total: extra.total,
        subtotal: extra.total,
      },
    });
  };
  const pay = (bookingId: string, amount: number, method: "CASH" | "UPI", date: string) =>
    db.payment.create({ data: { bookingId, amount, method, status: "PAID", paidAt: zonedToUtc(date, 15 * 60, tz) } });

  try {
    // Previous week: one paid session by customer A.
    const earlier = await booking("2019-03-01", 12 * 60, 60, { status: "COMPLETED", total: 100, phone: PHONE.a });
    await pay(earlier.id, 100, "CASH", "2019-03-01");

    // Report week: Mon 4 – Sun 10 March 2019.
    const b1 = await booking("2019-03-04", 18 * 60, 60, { status: "COMPLETED", total: 200, phone: PHONE.a });
    await pay(b1.id, 200, "UPI", "2019-03-04");
    const b2 = await booking("2019-03-05", 23 * 60 + 30, 60, { status: "COMPLETED", total: 300, phone: PHONE.b, source: "WALK_IN" });
    await pay(b2.id, 100, "CASH", "2019-03-06");
    await booking("2019-03-06", 12 * 60, 90, { status: "CANCELLED", total: 150, phone: PHONE.a });
    await booking("2019-03-07", 12 * 60, 30, { status: "NO_SHOW", total: 100, phone: PHONE.c });
    await booking("2019-03-09", 10 * 60, 120, { status: "COMPLETED", total: null, phone: PHONE.c, source: "ADMIN" });
    // A late payment against last week's session lands in this week's revenue.
    await pay(earlier.id, 50, "CASH", "2019-03-08");

    const range = resolveRange({ from: "2019-03-04", to: "2019-03-10" }, tz);
    const { report, previous, rows } = await getReport(site, range);
    const s = report.summary;

    console.log("\nSummary");
    eq("period is 7 days", range.days, 7);
    eq("revenue counts payments by the day they were paid", s.revenue, 350);
    eq("payment count", s.paymentCount, 3);
    eq("all bookings in the period", s.bookings, 5);
    eq("kept bookings exclude cancelled and no-show", s.kept, 3);
    eq("cancelled and no-show counts", [s.cancelled, s.noShow], [1, 1]);
    eq("cancellation rate", s.cancellationRate, 0.2);
    eq("booked minutes", s.bookedMinutes, 240);
    eq("billed value ignores unpriced bookings", s.billed, 500);
    eq("average value over priced bookings only", s.averageValue, 250);
    eq("unpriced bookings are reported", s.unpriced, 1);
    eq("unpaid balance on completed sessions", [s.outstanding, s.outstandingCount], [200, 1]);
    eq("distinct customers", s.customers, 3);
    eq("new and returning customers", [s.newCustomers, s.returningCustomers], [2, 1]);

    console.log("\nBreakdowns");
    eq("one point per day", report.series.length, 7);
    eq("revenue per day", report.series.map((d) => d.revenue), [200, 0, 100, 0, 50, 0, 0]);
    eq("bookings per day", report.series.map((d) => d.bookings), [1, 1, 0, 0, 0, 1, 0]);
    eq("payment methods, largest first", report.methods.map((m) => [m.method, m.amount, m.count]), [["UPI", 200, 1], ["CASH", 150, 2]]);
    eq("sources", Object.fromEntries(report.sources.map((x) => [x.source, x.bookings])), { ONLINE: 1, WALK_IN: 1, ADMIN: 1 });
    eq("statuses", Object.fromEntries(report.statuses.map((x) => [x.status, x.count])), { COMPLETED: 3, CANCELLED: 1, NO_SHOW: 1 });
    const row = report.stations.find((x) => x.id === station.id);
    eq("station totals", [row?.bookings, row?.minutes, row?.billed], [3, 240, 500]);
    check(
      "station share of open hours",
      report.openMinutes > 0 ? Math.abs((row?.utilisation ?? 0) - 240 / report.openMinutes) < 1e-9 : row?.utilisation === null,
    );
    const top = report.customers[0];
    eq("top customer by billed value", [top?.phone, top?.billed], [PHONE.b, 300]);

    console.log("\nBusiest times");
    const cell = (day: number, hour: number) => report.heat.rows[day][report.heat.hours.indexOf(hour)] ?? 0;
    eq("Monday 6 PM holds a full hour", cell(1, 18), 60);
    eq("a session across midnight is split between two days", [cell(2, 23), cell(3, 0)], [30, 30]);
    eq("Saturday 10 AM and 11 AM", [cell(6, 10), cell(6, 11)], [60, 60]);
    eq("heat total equals booked minutes", report.heat.rows.flat().reduce((a, b) => a + b, 0), 240);
    eq("cancelled time is not in the heatmap", cell(3, 12), 0);

    console.log("\nComparison and rows");
    eq("previous period is the 7 days before", [previous.range.from, previous.range.to], ["2019-02-25", "2019-03-03"]);
    eq("previous period figures", [previous.summary.revenue, previous.summary.kept], [100, 1]);
    eq("export rows match the report", [rows.bookings.length, rows.payments.length], [5, 3]);

    // Walk-ins registered without a phone number are separate people, not one customer.
    await booking("2019-03-20", 12 * 60, 60, { status: "COMPLETED", total: 100, phone: "", name: "Walk-in One", source: "WALK_IN" });
    await booking("2019-03-20", 14 * 60, 60, { status: "COMPLETED", total: 100, phone: "", name: "Walk-in Two", source: "WALK_IN" });
    const walkIns = (await getReport(site, resolveRange({ from: "2019-03-20", to: "2019-03-20" }, tz))).report;
    eq("customers without a phone are told apart by name", [walkIns.summary.customers, walkIns.summary.newCustomers, walkIns.customers.length], [2, 2, 2]);

    console.log("\nPeriods");
    const now = zonedToUtc("2026-12-27", 12 * 60, tz);
    const month = resolveRange({ range: "month" }, tz, now);
    eq("this month starts on the 1st and ends today", [month.from, month.to], ["2026-12-01", "2026-12-27"]);
    const last = resolveRange({ range: "last-month" }, tz, now);
    eq("last month is the whole calendar month", [last.from, last.to, last.days], ["2026-11-01", "2026-11-30", 30]);
    eq("default is the last 30 days", resolveRange({}, tz, now).days, 30);
    const future = resolveRange({ from: "2026-12-20", to: "2027-06-01" }, tz, now);
    eq("a period never runs past today", future.to, "2026-12-27");
    const swapped = resolveRange({ from: "2026-12-10", to: "2026-12-01" }, tz, now);
    eq("reversed dates are put in order", [swapped.from, swapped.to], ["2026-12-01", "2026-12-10"]);
    eq("long periods are capped", resolveRange({ from: "2020-01-01", to: "2026-12-27" }, tz, now).days, 366);
    eq("bad dates fall back to the default", resolveRange({ from: "2026-02-31", to: "x" }, tz, now).preset, "30d");
    eq("grouping by day, week, month", [bucketFor(31), bucketFor(90), bucketFor(366)], ["day", "week", "month"]);
    const weekly = (await getReport(site, resolveRange({ from: "2019-02-01", to: "2019-04-30" }, tz))).report;
    eq("weekly grouping keeps the totals", [weekly.bucket, weekly.series.reduce((a, d) => a + d.revenue, 0), weekly.series.reduce((a, d) => a + d.bookings, 0)], ["week", 450, 6]);

    console.log("\nCSV");
    const csv = toCsv(["Name", "Amount"], [["=HYPERLINK(\"x\")", 10], ["Rao, \"Sam\"", null], ["+91 90000 00001", 2.5]]);
    eq(
      "formula text is neutralised, commas and quotes are escaped, phones stay readable",
      csv,
      'Name,Amount\r\n"\'=HYPERLINK(""x"")",10\r\n"Rao, ""Sam""",\r\n+91 90000 00001,2.5\r\n',
    );
  } finally {
    await cleanup();
    await db.$disconnect();
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
