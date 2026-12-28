"use client";

import { useEffect, useState } from "react";
import type { DayAvailability } from "@/server/services/availability";

/** Live free/taken start times for one station, day and session length. */
export function useAvailability(stationId: string, date: string, duration: number) {
  const key = `${stationId}|${date}|${duration}`;
  const [result, setResult] = useState<{ key: string; data: DayAvailability | null } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const requestKey = `${stationId}|${date}|${duration}`;
    fetch(`/api/availability?stationId=${stationId}&date=${date}&duration=${duration}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((res) => (res.ok ? (res.json() as Promise<DayAvailability>) : null))
      .then((data) => setResult({ key: requestKey, data }))
      .catch((error: unknown) => {
        if ((error as Error).name !== "AbortError") setResult({ key: requestKey, data: null });
      });
    return () => controller.abort();
  }, [stationId, date, duration]);

  const current = result?.key === key ? result : null;
  return { loading: !current, failed: !!current && !current.data, data: current?.data ?? null };
}

/** Link into the booking page with everything chosen so far. */
export function bookHref(o: { slug: string; date?: string; duration?: number; start?: number; gameId?: string | null; players?: number }) {
  const params = new URLSearchParams({ station: o.slug });
  if (o.date && o.duration && o.start !== undefined) {
    params.set("date", o.date);
    params.set("duration", String(o.duration));
    params.set("start", String(o.start));
  }
  if (o.gameId) params.set("game", o.gameId);
  if (o.players && o.players > 1) params.set("players", String(o.players));
  return `/book?${params}`;
}
