/**
 * Time helpers. Everything is stored in UTC; the venue's own time zone
 * (Location.timezone) is used to turn "a date and a time of day" into an
 * instant and back. Safe to import from client components.
 */

export const DEFAULT_TZ = "Asia/Kolkata";

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(tz: string) {
  let formatter = partsFormatters.get(tz);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsFormatters.set(tz, formatter);
  }
  return formatter;
}

function zonedFields(date: Date, tz: string) {
  const fields: Record<string, number> = {};
  for (const part of partsFormatter(tz).formatToParts(date)) {
    if (part.type !== "literal") fields[part.type] = Number(part.value);
  }
  return fields as {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
  };
}

/** Offset of the zone at the given instant, in milliseconds (local − UTC). */
function offsetMs(date: Date, tz: string) {
  const f = zonedFields(date, tz);
  const asUtc = Date.UTC(f.year, f.month - 1, f.day, f.hour, f.minute, f.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** "2026-12-27" + minutes after local midnight → the UTC instant. */
export function zonedToUtc(dateStr: string, minutes: number, tz = DEFAULT_TZ) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const naive = Date.UTC(y, m - 1, d, 0, minutes);
  const first = offsetMs(new Date(naive), tz);
  let utc = naive - first;
  const second = offsetMs(new Date(utc), tz);
  if (second !== first) utc = naive - second;
  return new Date(utc);
}

/** The local calendar date, minutes after midnight and weekday of an instant. */
export function localParts(date: Date, tz = DEFAULT_TZ) {
  const f = zonedFields(date, tz);
  const dateStr = `${f.year}-${String(f.month).padStart(2, "0")}-${String(f.day).padStart(2, "0")}`;
  return {
    dateStr,
    minutes: f.hour * 60 + f.minute,
    dayOfWeek: dayOfWeek(dateStr),
  };
}

export function todayStr(tz = DEFAULT_TZ, now = new Date()) {
  return localParts(now, tz).dateStr;
}

export function isDateStr(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function addDays(dateStr: string, days: number) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday. */
export function dayOfWeek(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Start and end instants of a local calendar day. */
export function dayRange(dateStr: string, tz = DEFAULT_TZ) {
  return { start: zonedToUtc(dateStr, 0, tz), end: zonedToUtc(addDays(dateStr, 1), 0, tz) };
}

export const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/** 630 → "10:30 AM". Values past midnight (≥ 1440) wrap around. */
export function minutesLabel(minutes: number) {
  const wrapped = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  const suffix = h < 12 ? "AM" : "PM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** 630 → "10:30" (for <input type="time">). */
export function minutesToInput(minutes: number) {
  const wrapped = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

/** "10:30" → 630. Returns null when malformed. */
export function inputToMinutes(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}

export function durationLabel(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return h === 1 ? "1 hour" : `${h} hours`;
  return `${h} h ${m} min`;
}

export function formatTime(date: Date | string, tz = DEFAULT_TZ) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: tz,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(new Date(date))
    .toUpperCase();
}

export function formatDate(date: Date | string, tz = DEFAULT_TZ) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: tz,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(date));
}

export function formatDateTime(date: Date | string, tz = DEFAULT_TZ) {
  return `${formatDate(date, tz)}, ${formatTime(date, tz)}`;
}

/** "2026-12-27" → "Sun, 27 Dec". */
export function formatDateStr(dateStr: string, withYear = false) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  }).format(new Date(Date.UTC(y, m - 1, d)));
}
