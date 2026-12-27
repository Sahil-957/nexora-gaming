import { DAY_NAMES, inputToMinutes } from "@/lib/time";

export type HoursRow = { dayOfWeek: number; isClosed: boolean; opensAt: number; closesAt: number };

export type ParsedHours =
  | { ok: true; rows: HoursRow[] }
  | { ok: false; fieldErrors: Record<string, string[]> };

/**
 * Turns the opening-hours form (closed_0…6, opens_0…6, closes_0…6 as "HH:MM")
 * into rows that satisfy the database rule
 * `0 <= opensAt < 1440 AND closesAt > opensAt AND closesAt <= 2880`.
 *
 * A closing time at or before the opening time means "after midnight", so
 * 18:00 → 02:00 is stored as 1080 → 1560, and 10:00 → 10:00 as a full 24 hours.
 * Closed days keep whatever valid times were entered (or the fallback) so the
 * row stays valid and the times reappear when the day is reopened.
 */
export function parseHoursForm(
  values: Record<string, string | undefined>,
  fallback: { opensAt: number; closesAt: number } = { opensAt: 600, closesAt: 1380 },
): ParsedHours {
  const rows: HoursRow[] = [];
  const fieldErrors: Record<string, string[]> = {};

  for (let day = 0; day < 7; day++) {
    const isClosed = values[`closed_${day}`] === "on";
    const opens = inputToMinutes(values[`opens_${day}`] ?? "");
    const closes = inputToMinutes(values[`closes_${day}`] ?? "");

    if (opens === null || closes === null) {
      if (isClosed) {
        rows.push({ dayOfWeek: day, isClosed: true, ...fallback });
        continue;
      }
      if (opens === null) fieldErrors[`opens_${day}`] = [`Enter an opening time for ${DAY_NAMES[day]}.`];
      if (closes === null) fieldErrors[`closes_${day}`] = [`Enter a closing time for ${DAY_NAMES[day]}.`];
      continue;
    }

    const closesAt = closes <= opens ? closes + 1440 : closes;
    rows.push({ dayOfWeek: day, isClosed, opensAt: opens, closesAt });
  }

  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };
  return { ok: true, rows };
}
