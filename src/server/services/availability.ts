import "server-only";
import { db } from "@/lib/db";
import { addDays, dayOfWeek, isDateStr, minutesLabel, todayStr, zonedToUtc } from "@/lib/time";
import type { Site } from "./site";

/** Booking statuses that hold a station's time. Mirrors the SQL exclusion constraint. */
export const ACTIVE_BOOKING_STATUSES = ["PENDING", "CONFIRMED", "CHECKED_IN", "IN_PROGRESS"] as const;

export type Slot = { startMinutes: number; label: string; available: boolean };

export type DayAvailability =
  | { open: true; opensAt: number; closesAt: number; slots: Slot[] }
  | { open: false; reason: string; slots: [] };

export function hoursFor(site: Site, dateStr: string) {
  const hours = site.hours.find((h) => h.dayOfWeek === dayOfWeek(dateStr));
  if (!hours || hours.isClosed) return null;
  return hours;
}

/** Allowed durations, from the minimum to the maximum in slot-sized steps. */
export function durationOptions(site: Site) {
  const { minBookingMinutes: min, maxBookingMinutes: max, slotIntervalMinutes: step } = site.settings;
  const options: number[] = [];
  for (let d = min; d <= max; d += step) options.push(d);
  return options.length ? options : [min];
}

/**
 * Checks a requested window against the venue's public booking rules.
 * Returns an error message, or null when the window is acceptable.
 */
export function checkPublicBookingRules(
  site: Site,
  dateStr: string,
  startMinutes: number,
  durationMinutes: number,
  now = new Date(),
): string | null {
  const { settings, location } = site;
  if (!isDateStr(dateStr)) return "Please choose a valid date.";

  const today = todayStr(location.timezone, now);
  if (dateStr < today) return "That date has already passed.";
  if (dateStr > addDays(today, settings.maxAdvanceDays)) {
    return `Bookings open up to ${settings.maxAdvanceDays} days in advance.`;
  }

  if (!durationOptions(site).includes(durationMinutes)) return "Please choose one of the listed durations.";

  const hours = hoursFor(site, dateStr);
  if (!hours) return "The venue is closed on that day.";

  if ((startMinutes - hours.opensAt) % settings.slotIntervalMinutes !== 0 || startMinutes < hours.opensAt) {
    return "Please choose one of the listed start times.";
  }
  if (startMinutes + durationMinutes > hours.closesAt) {
    return "That session would run past closing time.";
  }

  const startAt = zonedToUtc(dateStr, startMinutes, location.timezone);
  if (startAt.getTime() < now.getTime() + settings.leadTimeMinutes * 60_000) {
    return "That start time is no longer available.";
  }
  return null;
}

/**
 * Real availability for one station on one day: opening hours, minus the time
 * already held by active bookings, minus start times that have passed.
 */
export async function getDayAvailability(
  site: Site,
  stationId: string,
  dateStr: string,
  durationMinutes: number,
  now = new Date(),
): Promise<DayAvailability> {
  const { settings, location } = site;

  if (!settings.onlineBookingEnabled) {
    return { open: false, reason: "Online booking is currently paused.", slots: [] };
  }
  if (!isDateStr(dateStr)) return { open: false, reason: "Please choose a valid date.", slots: [] };

  const today = todayStr(location.timezone, now);
  if (dateStr < today) return { open: false, reason: "That date has already passed.", slots: [] };
  if (dateStr > addDays(today, settings.maxAdvanceDays)) {
    return {
      open: false,
      reason: `Bookings open up to ${settings.maxAdvanceDays} days in advance.`,
      slots: [],
    };
  }

  const hours = hoursFor(site, dateStr);
  if (!hours) return { open: false, reason: "The venue is closed on this day.", slots: [] };

  const station = await db.gamingStation.findUnique({
    where: { id: stationId },
    select: { status: true, isBookableOnline: true },
  });
  if (!station || station.status === "DISABLED" || !station.isBookableOnline) {
    return { open: false, reason: "This station cannot be booked online.", slots: [] };
  }
  if (station.status === "MAINTENANCE") {
    return { open: false, reason: "This station is under maintenance.", slots: [] };
  }

  const dayStart = zonedToUtc(dateStr, hours.opensAt, location.timezone);
  const dayEnd = zonedToUtc(dateStr, hours.closesAt, location.timezone);

  const bookings = await db.booking.findMany({
    where: {
      stationId,
      status: { in: [...ACTIVE_BOOKING_STATUSES] },
      startAt: { lt: dayEnd },
      endAt: { gt: dayStart },
    },
    select: { startAt: true, endAt: true },
  });

  const earliest = now.getTime() + settings.leadTimeMinutes * 60_000;
  const slots: Slot[] = [];

  for (
    let start = hours.opensAt;
    start + durationMinutes <= hours.closesAt;
    start += settings.slotIntervalMinutes
  ) {
    const startAt = zonedToUtc(dateStr, start, location.timezone).getTime();
    const endAt = startAt + durationMinutes * 60_000;
    const taken = bookings.some((b) => b.startAt.getTime() < endAt && b.endAt.getTime() > startAt);
    slots.push({
      startMinutes: start,
      label: minutesLabel(start),
      available: !taken && startAt >= earliest,
    });
  }

  return { open: true, opensAt: hours.opensAt, closesAt: hours.closesAt, slots };
}
