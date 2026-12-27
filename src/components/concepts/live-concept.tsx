"use client";

import Link from "next/link";
import { useState } from "react";
import { Flag, Sofa } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { durationLabel } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ConceptData, ConceptStation } from "./data";
import { firstOpen, FreeTimes } from "./free-times";
import { useAvailability } from "./use-availability";

/**
 * Concept "Live Now": a scoreboard. Each station is a big card whose headline
 * is its next free time, with the following times as chips. Built for a phone
 * held in one hand.
 */
export function LiveConcept({ venue, area, setups, dates, durations, currency, games }: ConceptData) {
  const [date, setDate] = useState(() => firstOpen(dates));
  const [duration, setDuration] = useState(durations[0]);
  const [gameId, setGameId] = useState("");
  const day = dates.find((d) => d.date === date);

  return (
    <div className="min-h-svh bg-ink text-drop">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
        <Link href="/concepts" className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/nexora-logo.jpg" alt="" className="size-9 rounded-full" />
          <span className="font-heading font-semibold">{venue}</span>
        </Link>
        <span className="flex items-center gap-2 rounded-full bg-drop/10 px-3 py-1.5 font-mono text-xs tracking-widest uppercase">
          <span className="size-2 animate-pulse rounded-full bg-mint" /> Live schedule
        </span>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-28">
        <p className="font-mono text-xs tracking-[0.25em] text-muted-foreground uppercase">PS5 gaming · Racing sim{area ? ` · ${area}` : ""}</p>
        <h1 className="mt-1 font-heading text-4xl leading-none font-bold sm:text-5xl">
          Next free, <span className="text-volt">{day?.label.toLowerCase() ?? "today"}</span>.
        </h1>

        <div className="mt-5 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Day">
          {dates.map((d) => (
            <button
              key={d.date}
              type="button"
              disabled={d.closed}
              aria-pressed={d.date === date}
              onClick={() => setDate(d.date)}
              className={cn(
                "h-9 shrink-0 rounded-full px-4 text-sm font-medium disabled:opacity-30",
                d.date === date ? "bg-volt text-paper" : "bg-drop/10",
              )}
            >
              {d.label}
            </button>
          ))}
        </div>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Session length">
          {durations.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={d === duration}
              onClick={() => setDuration(d)}
              className={cn("h-9 shrink-0 rounded-full px-4 text-sm font-medium", d === duration ? "bg-drop text-paper" : "bg-drop/10")}
            >
              {durationLabel(d)}
            </button>
          ))}
        </div>

        {setups.length === 0 ? (
          <p className="mt-10 text-muted-foreground">Online booking is not open yet.</p>
        ) : (
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {setups.flatMap((setup) =>
              setup.stations.map((station) => (
                <StationCard key={station.id} station={station} racing={setup.kind === "racing"} date={date} duration={duration} currency={currency} gameId={gameId || null} />
              )),
            )}
          </div>
        )}
      </main>

      {games.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-drop/15 bg-paper/95 px-4 py-3 backdrop-blur">
          <label className="mx-auto flex max-w-3xl items-center gap-3 text-sm">
            <span className="shrink-0 text-muted-foreground">Playing</span>
            <select value={gameId} onChange={(e) => setGameId(e.target.value)} className="h-10 min-w-0 flex-1 rounded-full bg-drop/10 px-4 font-medium outline-none">
              <option value="">Decide at the venue</option>
              {games.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}

function StationCard({
  station,
  racing,
  date,
  duration,
  currency,
  gameId,
}: {
  station: ConceptStation;
  racing: boolean;
  date: string;
  duration: number;
  currency: string;
  gameId: string | null;
}) {
  // Same request as the chips below, so the browser answers it once.
  const { loading, data } = useAvailability(station.id, date, duration);
  const next = data?.open ? data.slots.find((s) => s.available) : undefined;
  const Icon = racing ? Flag : Sofa;

  return (
    <article className="rounded-3xl border-2 border-drop/10 bg-paper p-5 shadow-lg">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <span className={cn("grid size-8 place-items-center rounded-xl", racing ? "bg-coral" : "bg-sun")}>
            <Icon className="size-4" aria-hidden />
          </span>
          {station.name}
        </h2>
        <span className="text-xs text-muted-foreground">
          {station.hourlyRate === null ? "Price at venue" : `${formatMoney(station.hourlyRate, currency)}/h`}
        </span>
      </div>
      <p className="mt-4 font-mono text-xs tracking-widest text-muted-foreground uppercase">Next free</p>
      <p className="font-mono text-5xl leading-none font-bold tabular-nums">{loading ? "··:··" : next ? next.label.replace(/ (AM|PM)/, "") : "—"}
        {next && <span className="ml-1 text-lg">{next.label.slice(-2)}</span>}
      </p>
      <div className="mt-4">
        <FreeTimes
          station={station}
          date={date}
          duration={duration}
          gameId={gameId}
          limit={6}
          className="grid grid-cols-3 gap-2"
          buttonClassName="h-11 rounded-xl bg-mint font-mono text-sm font-semibold transition-colors hover:bg-drop hover:text-paper"
        />
      </div>
    </article>
  );
}
