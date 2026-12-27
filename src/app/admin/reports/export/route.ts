import { NextResponse, type NextRequest } from "next/server";
import { assertPermission, AuthorizationError, can } from "@/lib/auth/session";
import { displayPhone } from "@/lib/format";
import { formatTime, localParts } from "@/lib/time";
import { audit } from "@/server/services/audit";
import { buildReport, loadReportRows, resolveRange, toCsv } from "@/server/services/reports";
import { getSite } from "@/server/services/site";

const TYPES = ["bookings", "payments", "summary"] as const;

/**
 * CSV download of the rows behind a report.
 *
 *   GET /admin/reports/export?type=bookings|payments|summary&from=YYYY-MM-DD&to=YYYY-MM-DD
 *
 * Needs `reports.view`. Customer phone numbers are included only for people
 * who may also see them on the bookings pages.
 */
export async function GET(request: NextRequest) {
  let user;
  try {
    user = await assertPermission("reports.view");
  } catch (error) {
    if (error instanceof AuthorizationError) return new NextResponse("You do not have permission to export reports.", { status: 403 });
    throw error;
  }

  const params = request.nextUrl.searchParams;
  const type = TYPES.find((t) => t === params.get("type"));
  if (!type) return new NextResponse("Unknown export type.", { status: 400 });

  const site = await getSite();
  const tz = site.location.timezone;
  const range = resolveRange(
    { range: params.get("range") ?? undefined, from: params.get("from") ?? undefined, to: params.get("to") ?? undefined },
    tz,
  );
  const rows = await loadReportRows(site.location.id, range.start, range.end);
  const date = (value: Date) => localParts(value, tz).dateStr;
  const time = (value: Date) => formatTime(value, tz);

  let csv: string;
  if (type === "bookings") {
    const withPhone = can(user, "bookings.view");
    csv = toCsv(
      [
        "Reference", "Date", "Start time", "Duration (min)", "Station", "Game", "Players", "Customer",
        ...(withPhone ? ["Phone"] : []),
        "Source", "Status", "Coupon", "Discount", "Total", "Paid", "Balance",
      ],
      rows.bookings.map((b) => [
        b.reference, date(b.startAt), time(b.startAt), b.durationMinutes, b.stationName, b.gameTitle, b.players, b.customerName,
        ...(withPhone ? [b.customerPhone ? displayPhone(b.customerPhone) : null] : []),
        b.source, b.status, b.couponCode, b.discount, b.total, b.paid,
        b.total === null ? null : Math.max(0, Math.round((b.total - b.paid) * 100) / 100),
      ]),
    );
  } else if (type === "payments") {
    csv = toCsv(
      ["Date paid", "Time", "Amount", "Method", "Booking", "Customer", "Recorded by", "Note"],
      rows.payments.map((p) => [date(p.paidAt), time(p.paidAt), p.amount, p.method, p.bookingReference, p.customerName, p.recordedBy, p.note]),
    );
  } else {
    const report = buildReport({
      range,
      timezone: tz,
      hours: site.hours,
      stations: [],
      bookings: rows.bookings,
      payments: rows.payments,
      returningPhones: new Set(),
    });
    csv = toCsv(
      ["Period", "Revenue collected", "Bookings", "Hours booked"],
      report.series.map((point) => [point.longLabel, point.revenue, point.bookings, Math.round((point.minutes / 60) * 100) / 100]),
    );
  }

  await audit({
    actorId: user.id,
    action: "report.export",
    entityType: "Report",
    entityId: type,
    metadata: { from: range.from, to: range.to },
  });

  // The byte-order mark makes Excel read the file as UTF-8.
  return new NextResponse(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="nexora-${type}-${range.from}_${range.to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
