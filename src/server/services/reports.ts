import "server-only";
import { db } from "@/lib/db";
import type { BookingSource, BookingStatus, PaymentMethod } from "@/generated/prisma/enums";
import { addDays, dayOfWeek, formatDateStr, isDateStr, localParts, todayStr, zonedToUtc } from "@/lib/time";

/**
 * Business reports. Everything is calculated from stored bookings and payments;
 * nothing is estimated.
 *
 * Definitions used throughout:
 *  - Revenue is money actually received: payments marked PAID, counted on the
 *    day they were paid (not the day of the session).
 *  - A booking belongs to the period its session starts in.
 *  - "Kept" bookings are all bookings except cancelled ones and no-shows.
 */

export const MAX_RANGE_DAYS = 366;

export const RANGE_PRESETS = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "month", label: "This month" },
  { key: "last-month", label: "Last month" },
] as const;

export type RangePreset = (typeof RANGE_PRESETS)[number]["key"];

export type ReportRange = {
  /** First and last local calendar day, inclusive. */
  from: string;
  to: string;
  days: number;
  start: Date;
  end: Date;
  preset: RangePreset | null;
  label: string;
};

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

function makeRange(from: string, to: string, tz: string, preset: RangePreset | null): ReportRange {
  const presetLabel = RANGE_PRESETS.find((p) => p.key === preset)?.label;
  return {
    from,
    to,
    days: daysBetween(from, to),
    start: zonedToUtc(from, 0, tz),
    end: zonedToUtc(addDays(to, 1), 0, tz),
    preset,
    label: presetLabel ?? (from === to ? formatDateStr(from, true) : `${formatDateStr(from, true)} – ${formatDateStr(to, true)}`),
  };
}

/**
 * Turns `?range=` or `?from=&to=` into a concrete period in the venue's time
 * zone. Bad or missing input falls back to the last 30 days; the period never
 * runs past today and never exceeds MAX_RANGE_DAYS.
 */
export function resolveRange(
  input: { range?: string; from?: string; to?: string },
  tz: string,
  now = new Date(),
): ReportRange {
  const today = todayStr(tz, now);

  if (input.from && input.to && isDateStr(input.from) && isDateStr(input.to)) {
    let from = input.from <= input.to ? input.from : input.to;
    let to = input.from <= input.to ? input.to : input.from;
    if (to > today) to = today;
    if (from > to) from = to;
    if (daysBetween(from, to) > MAX_RANGE_DAYS) from = addDays(to, -(MAX_RANGE_DAYS - 1));
    return makeRange(from, to, tz, null);
  }

  const preset = RANGE_PRESETS.find((p) => p.key === input.range)?.key ?? "30d";
  const monthStart = `${today.slice(0, 7)}-01`;
  switch (preset) {
    case "today":
      return makeRange(today, today, tz, preset);
    case "7d":
      return makeRange(addDays(today, -6), today, tz, preset);
    case "90d":
      return makeRange(addDays(today, -89), today, tz, preset);
    case "month":
      return makeRange(monthStart, today, tz, preset);
    case "last-month": {
      const lastDay = addDays(monthStart, -1);
      return makeRange(`${lastDay.slice(0, 7)}-01`, lastDay, tz, preset);
    }
    default:
      return makeRange(addDays(today, -29), today, tz, "30d");
  }
}

/** The period of the same length that ends the day before `range` starts. */
export function previousRange(range: ReportRange, tz: string): ReportRange {
  return makeRange(addDays(range.from, -range.days), addDays(range.from, -1), tz, null);
}

// ───────────────────── Rows ─────────────────────

export type ReportBooking = {
  id: string;
  reference: string;
  startAt: Date;
  durationMinutes: number;
  players: number;
  status: BookingStatus;
  source: BookingSource;
  stationId: string;
  stationName: string;
  gameId: string | null;
  gameTitle: string | null;
  couponCode: string | null;
  customerName: string;
  customerPhone: string;
  total: number | null;
  discount: number;
  /** Everything paid against this booking so far, whenever it was paid. */
  paid: number;
  actualStartAt: Date | null;
  actualEndAt: Date | null;
};

export type ReportPayment = {
  id: string;
  amount: number;
  method: PaymentMethod;
  paidAt: Date;
  note: string | null;
  bookingId: string;
  bookingReference: string;
  customerName: string;
  recordedBy: string | null;
};

export async function loadReportRows(locationId: string, start: Date, end: Date) {
  const [bookings, payments] = await Promise.all([
    db.booking.findMany({
      where: { locationId, startAt: { gte: start, lt: end } },
      orderBy: { startAt: "asc" },
      select: {
        id: true,
        reference: true,
        startAt: true,
        durationMinutes: true,
        players: true,
        status: true,
        source: true,
        stationId: true,
        gameId: true,
        customerName: true,
        customerPhone: true,
        total: true,
        discount: true,
        actualStartAt: true,
        actualEndAt: true,
        station: { select: { name: true } },
        game: { select: { title: true } },
        coupon: { select: { code: true } },
        payments: { where: { status: "PAID" }, select: { amount: true } },
      },
    }),
    db.payment.findMany({
      where: { status: "PAID", paidAt: { gte: start, lt: end }, booking: { locationId } },
      orderBy: { paidAt: "asc" },
      select: {
        id: true,
        amount: true,
        method: true,
        paidAt: true,
        note: true,
        bookingId: true,
        booking: { select: { reference: true, customerName: true } },
        recordedBy: { select: { profile: { select: { fullName: true } } } },
      },
    }),
  ]);

  return {
    bookings: bookings.map(
      (b): ReportBooking => ({
        id: b.id,
        reference: b.reference,
        startAt: b.startAt,
        durationMinutes: b.durationMinutes,
        players: b.players,
        status: b.status,
        source: b.source,
        stationId: b.stationId,
        stationName: b.station.name,
        gameId: b.gameId,
        gameTitle: b.game?.title ?? null,
        couponCode: b.coupon?.code ?? null,
        customerName: b.customerName,
        customerPhone: b.customerPhone,
        total: b.total === null ? null : Number(b.total),
        discount: Number(b.discount),
        paid: b.payments.reduce((sum, p) => sum + Number(p.amount), 0),
        actualStartAt: b.actualStartAt,
        actualEndAt: b.actualEndAt,
      }),
    ),
    payments: payments.map(
      (p): ReportPayment => ({
        id: p.id,
        amount: Number(p.amount),
        method: p.method,
        paidAt: p.paidAt!,
        note: p.note,
        bookingId: p.bookingId,
        bookingReference: p.booking.reference,
        customerName: p.booking.customerName,
        recordedBy: p.recordedBy?.profile?.fullName ?? null,
      }),
    ),
  };
}

// ───────────────────── Aggregation (pure) ─────────────────────

const round2 = (value: number) => Math.round(value * 100) / 100;
const isKept = (b: ReportBooking) => b.status !== "CANCELLED" && b.status !== "NO_SHOW";
/** Walk-ins can be registered without a phone number; those are told apart by name. */
const customerKey = (b: ReportBooking) => b.customerPhone || `name:${b.customerName.trim().toLowerCase()}`;

export type ReportSummary = ReturnType<typeof summarise>;

export function summarise(bookings: ReportBooking[], payments: ReportPayment[]) {
  const kept = bookings.filter(isKept);
  const priced = kept.filter((b) => b.total !== null);
  const completed = kept.filter((b) => b.status === "COMPLETED");
  const cancelled = bookings.filter((b) => b.status === "CANCELLED").length;
  const noShow = bookings.filter((b) => b.status === "NO_SHOW").length;
  const billed = round2(priced.reduce((sum, b) => sum + b.total!, 0));
  const owing = completed.filter((b) => b.total !== null && b.total - b.paid > 0.005);

  return {
    revenue: round2(payments.reduce((sum, p) => sum + p.amount, 0)),
    paymentCount: payments.length,
    bookings: bookings.length,
    kept: kept.length,
    completed: completed.length,
    cancelled,
    noShow,
    cancellationRate: bookings.length ? cancelled / bookings.length : null,
    noShowRate: bookings.length ? noShow / bookings.length : null,
    bookedMinutes: kept.reduce((sum, b) => sum + b.durationMinutes, 0),
    billed,
    discounts: round2(kept.reduce((sum, b) => sum + b.discount, 0)),
    averageValue: priced.length ? round2(billed / priced.length) : null,
    /** Kept bookings made before a price was set; they add nothing to billed value. */
    unpriced: kept.length - priced.length,
    outstanding: round2(owing.reduce((sum, b) => sum + (b.total! - b.paid), 0)),
    outstandingCount: owing.length,
    customers: new Set(kept.map(customerKey)).size,
  };
}

export type Bucket = "day" | "week" | "month";

export type SeriesPoint = {
  key: string;
  /** Short axis label and a full label for tooltips and tables. */
  label: string;
  longLabel: string;
  revenue: number;
  bookings: number;
  minutes: number;
};

export function bucketFor(days: number): Bucket {
  if (days <= 31) return "day";
  if (days <= 182) return "week";
  return "month";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayMonth = (dateStr: string) => `${Number(dateStr.slice(8))} ${MONTHS[Number(dateStr.slice(5, 7)) - 1]}`;

function bucketKey(dateStr: string, bucket: Bucket) {
  if (bucket === "day") return dateStr;
  if (bucket === "month") return dateStr.slice(0, 7);
  // Weeks start on Monday.
  return addDays(dateStr, -((dayOfWeek(dateStr) + 6) % 7));
}

type HoursRow = { dayOfWeek: number; isClosed: boolean; opensAt: number; closesAt: number };

export type ReportInput = {
  range: ReportRange;
  timezone: string;
  hours: HoursRow[];
  stations: { id: string; name: string }[];
  bookings: ReportBooking[];
  payments: ReportPayment[];
  /** Phone numbers in this period that also have an earlier kept booking. Customers without a phone number always count as new. */
  returningPhones: Set<string>;
};

export type Report = ReturnType<typeof buildReport>;

export function buildReport(input: ReportInput) {
  const { range, timezone: tz, bookings, payments } = input;
  const kept = bookings.filter(isKept);
  const summary = summarise(bookings, payments);

  // ── Time series: every bucket in the period is present, including empty ones.
  const bucket = bucketFor(range.days);
  const series = new Map<string, SeriesPoint>();
  for (let i = 0; i < range.days; i++) {
    const date = addDays(range.from, i);
    const key = bucketKey(date, bucket);
    if (series.has(key)) continue;
    let label: string;
    let longLabel: string;
    if (bucket === "day") {
      label = dayMonth(date);
      longLabel = formatDateStr(date, true);
    } else if (bucket === "month") {
      label = `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(2, 4)}`;
      longLabel = `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
    } else {
      const first = key < range.from ? range.from : key;
      const lastOfWeek = addDays(key, 6);
      const last = lastOfWeek > range.to ? range.to : lastOfWeek;
      label = dayMonth(first);
      longLabel = first === last ? formatDateStr(first, true) : `${dayMonth(first)} – ${dayMonth(last)} ${last.slice(0, 4)}`;
    }
    series.set(key, { key, label, longLabel, revenue: 0, bookings: 0, minutes: 0 });
  }
  for (const p of payments) {
    const point = series.get(bucketKey(localParts(p.paidAt, tz).dateStr, bucket));
    if (point) point.revenue = round2(point.revenue + p.amount);
  }

  // ── Per-booking breakdowns.
  const stations = new Map(
    input.stations.map((s) => [s.id, { id: s.id, name: s.name, bookings: 0, minutes: 0, billed: 0 }]),
  );
  const games = new Map<string, { id: string; title: string; bookings: number; minutes: number }>();
  const customers = new Map<string, { phone: string; name: string; bookings: number; minutes: number; billed: number }>();
  const coupons = new Map<string, { code: string; uses: number; discount: number }>();
  const sources = new Map<BookingSource, { source: BookingSource; bookings: number; billed: number }>();
  const heat = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));

  for (const b of kept) {
    const local = localParts(b.startAt, tz);
    const point = series.get(bucketKey(local.dateStr, bucket));
    if (point) {
      point.bookings += 1;
      point.minutes += b.durationMinutes;
    }

    const station = stations.get(b.stationId) ?? { id: b.stationId, name: b.stationName, bookings: 0, minutes: 0, billed: 0 };
    station.bookings += 1;
    station.minutes += b.durationMinutes;
    station.billed = round2(station.billed + (b.total ?? 0));
    stations.set(b.stationId, station);

    const source = sources.get(b.source) ?? { source: b.source, bookings: 0, billed: 0 };
    source.bookings += 1;
    source.billed = round2(source.billed + (b.total ?? 0));
    sources.set(b.source, source);

    if (b.gameId && b.gameTitle) {
      const game = games.get(b.gameId) ?? { id: b.gameId, title: b.gameTitle, bookings: 0, minutes: 0 };
      game.bookings += 1;
      game.minutes += b.durationMinutes;
      games.set(b.gameId, game);
    }

    const customer = customers.get(customerKey(b)) ?? { phone: b.customerPhone, name: b.customerName, bookings: 0, minutes: 0, billed: 0 };
    customer.bookings += 1;
    customer.minutes += b.durationMinutes;
    customer.billed = round2(customer.billed + (b.total ?? 0));
    customer.name = b.customerName; // most recent spelling
    customers.set(customerKey(b), customer);

    if (b.couponCode) {
      const coupon = coupons.get(b.couponCode) ?? { code: b.couponCode, uses: 0, discount: 0 };
      coupon.uses += 1;
      coupon.discount = round2(coupon.discount + b.discount);
      coupons.set(b.couponCode, coupon);
    }

    // Spread the session across the clock hours it covers.
    let weekday = local.dayOfWeek;
    let minuteOfDay = local.minutes;
    let left = b.durationMinutes;
    while (left > 0) {
      const chunk = Math.min(left, 60 - (minuteOfDay % 60));
      heat[weekday][Math.floor(minuteOfDay / 60)] += chunk;
      left -= chunk;
      minuteOfDay += chunk;
      if (minuteOfDay >= 1440) {
        minuteOfDay = 0;
        weekday = (weekday + 1) % 7;
      }
    }
  }

  // ── Station utilisation against the opening hours currently configured.
  let openMinutes = 0;
  for (let i = 0; i < range.days; i++) {
    const hours = input.hours.find((h) => h.dayOfWeek === dayOfWeek(addDays(range.from, i)));
    if (hours && !hours.isClosed) openMinutes += Math.max(0, hours.closesAt - hours.opensAt);
  }

  // ── Heatmap window: opening hours, widened to include any session outside them.
  const open = input.hours.filter((h) => !h.isClosed);
  let fromHour = open.length ? Math.floor(Math.min(...open.map((h) => h.opensAt)) / 60) : 10;
  let toHour = open.length ? Math.ceil(Math.min(1440, Math.max(...open.map((h) => h.closesAt))) / 60) : 22;
  for (const row of heat) {
    row.forEach((minutes, hour) => {
      if (minutes > 0) {
        fromHour = Math.min(fromHour, hour);
        toHour = Math.max(toHour, hour + 1);
      }
    });
  }
  const heatHours = Array.from({ length: Math.max(1, toHour - fromHour) }, (_, i) => fromHour + i);

  const methods = new Map<PaymentMethod, { method: PaymentMethod; amount: number; count: number }>();
  for (const p of payments) {
    const method = methods.get(p.method) ?? { method: p.method, amount: 0, count: 0 };
    method.amount = round2(method.amount + p.amount);
    method.count += 1;
    methods.set(p.method, method);
  }

  const statuses = new Map<BookingStatus, number>();
  for (const b of bookings) statuses.set(b.status, (statuses.get(b.status) ?? 0) + 1);

  const keptPhones = new Set(kept.map(customerKey));
  const newCustomers = [...keptPhones].filter((key) => !input.returningPhones.has(key)).length;

  return {
    range,
    summary: { ...summary, newCustomers, returningCustomers: keptPhones.size - newCustomers },
    bucket,
    series: [...series.values()],
    methods: [...methods.values()].sort((a, b) => b.amount - a.amount),
    sources: [...sources.values()].sort((a, b) => b.bookings - a.bookings),
    statuses: [...statuses.entries()].map(([status, count]) => ({ status, count })).sort((a, b) => b.count - a.count),
    stations: [...stations.values()]
      .map((s) => ({ ...s, utilisation: openMinutes > 0 ? s.minutes / openMinutes : null }))
      .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name)),
    openMinutes,
    heat: {
      hours: heatHours,
      /** rows[dayOfWeek][i] = station-minutes booked in heatHours[i]. */
      rows: heat.map((row) => heatHours.map((hour) => row[hour])),
      max: Math.max(0, ...heat.flat()),
    },
    games: [...games.values()].sort((a, b) => b.bookings - a.bookings || b.minutes - a.minutes).slice(0, 8),
    customers: [...customers.values()].sort((a, b) => b.billed - a.billed || b.bookings - a.bookings).slice(0, 8),
    coupons: [...coupons.values()].sort((a, b) => b.uses - a.uses),
  };
}

// ───────────────────── Loader ─────────────────────

type SiteLike = {
  location: { id: string; timezone: string };
  hours: HoursRow[];
};

/** The full report for a period, plus the summary of the period before it for comparison. */
export async function getReport(site: SiteLike, range: ReportRange) {
  const tz = site.location.timezone;
  const previous = previousRange(range, tz);

  const [rows, previousRows, stations] = await Promise.all([
    loadReportRows(site.location.id, range.start, range.end),
    loadReportRows(site.location.id, previous.start, previous.end),
    db.gamingStation.findMany({
      where: { locationId: site.location.id, status: { not: "DISABLED" } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
  ]);

  const phones = [...new Set(rows.bookings.filter(isKept).map((b) => b.customerPhone))].filter(Boolean);
  const earlier = phones.length
    ? await db.booking.findMany({
        where: {
          locationId: site.location.id,
          customerPhone: { in: phones },
          startAt: { lt: range.start },
          status: { notIn: ["CANCELLED", "NO_SHOW"] },
        },
        distinct: ["customerPhone"],
        select: { customerPhone: true },
      })
    : [];

  return {
    report: buildReport({
      range,
      timezone: tz,
      hours: site.hours,
      stations,
      bookings: rows.bookings,
      payments: rows.payments,
      returningPhones: new Set(earlier.map((b) => b.customerPhone)),
    }),
    rows,
    previous: { range: previous, summary: summarise(previousRows.bookings, previousRows.payments) },
  };
}

// ───────────────────── CSV ─────────────────────

/**
 * RFC 4180 CSV. Text that a spreadsheet would run as a formula is prefixed
 * with an apostrophe, because customer names and notes are free text.
 */
export function toCsv(header: string[], rows: (string | number | null)[][]) {
  const cell = (value: string | number | null) => {
    if (value === null) return "";
    if (typeof value === "number") return String(value);
    // A plain phone number ("+91 98765 43210") is harmless and stays readable.
    const risky = /^[=+\-@\t\r]/.test(value) && !/^\+\d[\d ]*$/.test(value);
    const safe = risky ? `'${value}` : value;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
