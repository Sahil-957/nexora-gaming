"use client";

import { useEffect, useState } from "react";
import type { DayAvailability } from "@/server/services/availability";

export type GroupSlot = { startMinutes: number; label: string; free: string[] };
export type GroupAvailability = { loading: boolean; failed: boolean; closedReason: string | null; slots: GroupSlot[] };

/**
 * Live availability for several stations at once. For every start time it
 * lists which of the stations are really free, so the page can offer a time
 * and assign a station (or several, for a big group) itself.
 */
export function useGroupAvailability(stationIds: string[], date: string, duration: number): GroupAvailability {
  const ids = stationIds.join(",");
  const key = `${ids}|${date}|${duration}`;
  const [result, setResult] = useState<{ key: string; days: (DayAvailability | null)[] } | null>(null);

  useEffect(() => {
    if (!ids) return;
    const controller = new AbortController();
    const requestKey = `${ids}|${date}|${duration}`;
    Promise.all(
      ids.split(",").map((id) =>
        fetch(`/api/availability?stationId=${id}&date=${date}&duration=${duration}`, { signal: controller.signal, cache: "no-store" })
          .then((res) => (res.ok ? (res.json() as Promise<DayAvailability>) : null))
          .catch((error: unknown) => {
            if ((error as Error).name === "AbortError") throw error;
            return null;
          }),
      ),
    )
      .then((days) => setResult({ key: requestKey, days }))
      .catch(() => undefined);
    return () => controller.abort();
  }, [ids, date, duration]);

  if (!ids) return { loading: false, failed: false, closedReason: null, slots: [] };
  const current = result?.key === key ? result : null;
  if (!current) return { loading: true, failed: false, closedReason: null, slots: [] };
  if (current.days.every((d) => d === null)) return { loading: false, failed: true, closedReason: null, slots: [] };

  const list = stationIds;
  const byStart = new Map<number, GroupSlot>();
  let closedReason: string | null = null;
  current.days.forEach((day, i) => {
    if (!day) return;
    if (!day.open) {
      closedReason = day.reason;
      return;
    }
    for (const slot of day.slots) {
      const entry = byStart.get(slot.startMinutes) ?? { startMinutes: slot.startMinutes, label: slot.label, free: [] };
      if (slot.available) entry.free.push(list[i]);
      byStart.set(slot.startMinutes, entry);
    }
  });
  const slots = [...byStart.values()].sort((a, b) => a.startMinutes - b.startMinutes);
  return { loading: false, failed: false, closedReason: slots.length ? null : closedReason, slots };
}
