"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Flag, Loader2, Sofa } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { durationLabel } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ConceptData, ConceptStation } from "./data";
import { bookHref, useAvailability } from "./use-availability";

/**
 * Concept "Live Board": no hero at all. The first thing on the page is the
 * day's schedule for every couch and the racing sim, like a cinema timetable.
 * Green times are free; tap one to book it.
 */
export function BoardConcept({ venue, area, headline, setups, dates, durations, currency, games }: ConceptData) {
  const [date, setDate] = useState(() => dates.find((d) => !d.closed)?.date ?? dates[0].date);
  const [duration, setDuration] = useState(durations[0]);
  const [gameId, setGameId] = useState<string | null>(null);

  return (
    <div className="min-h-svh bg-surface-2 text-drop">
      <header className="border-b border-drop/10 bg-paper">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <Link href="/concepts" className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/nexora-logo.jpg" alt="" className="size-9 rounded-full" />
            <span className="leading-tight">
              <span className="block font-heading font-semibold">{venue}</span>
              <span className="block text-xs text-muted-foreground">PS5 gaming · Racing sim{area ? ` · ${area}` : ""}</span>
            </span>
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/games" className="hidden sm:block">
              Games
            </Link>
            <Link href="/pricing" className="hidden sm:block">
              Pricing
            </Link>
            <Link href="/contact">Find us</Link>
            <Link href="/account" className="rounded-lg border border-drop/20 px-3 py-1.5 font-medium">
              My bookings
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-5 py-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{headline}</p>
          <h1 className="font-heading text-3xl font-bold sm:text-4xl">Tap a green time to book it.</h1>

          {/* day tabs */}
          <div role="tablist" aria-label="Day" className="mt-6 grid auto-cols-fr grid-flow-col overflow-hidden rounded-xl border border-drop/15 bg-paper">
            {dates.map((d) => {
              const active = d.date === date;
              return (
                <button
                  key={d.date}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  disabled={d.closed}
                  onClick={() => setDate(d.date)}
                  className={cn(
                    "border-r border-drop/10 px-2 py-2.5 text-center text-sm transition-colors outline-none last:border-r-0 focus-visible:ring-3 focus-visible:ring-volt focus-visible:ring-inset disabled:opacity-40",
                    active ? "bg-drop text-paper" : "hover:bg-surface-2",
                  )}
                >
                  <span className="block font-semibold">{d.label}</span>
                  <span className={cn("hidden text-xs sm:block", active ? "text-paper/70" : "text-muted-foreground")}>
                    {d.closed ? "Closed" : d.short === d.label ? "\u00a0" : d.short}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Session length</span>
            {durations.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={d === duration}
                onClick={() => setDuration(d)}
                className={cn(
                  "h-8 rounded-lg border px-3 font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-volt",
                  d === duration ? "border-drop bg-drop text-paper" : "border-drop/15 bg-paper hover:border-drop/40",
                )}
              >
                {durationLabel(d)}
              </button>
            ))}
            <span className="ml-auto flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="size-3 rounded-sm bg-mint" /> Free
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-3 rounded-sm bg-drop/10" /> Taken
              </span>
            </span>
          </div>

          {/* the board */}
          {setups.length === 0 ? (
            <p className="mt-6 rounded-xl bg-paper p-8 text-center text-muted-foreground">Online booking is not open yet.</p>
          ) : (
            <div className="mt-5 grid gap-6">
              {setups.map((setup) => {
                const Icon = setup.kind === "racing" ? Flag : Sofa;
                return (
                  <section key={setup.key} aria-label={setup.label}>
                    <h2 className="mb-2 flex items-center gap-2 font-heading text-lg font-semibold">
                      <span className={cn("grid size-7 place-items-center rounded-lg", setup.kind === "racing" ? "bg-coral" : "bg-sun")}>
                        <Icon className="size-4" aria-hidden />
                      </span>
                      {setup.label}
                      <span className="text-sm font-normal text-muted-foreground">{setup.blurb}</span>
                    </h2>
                    <div className="divide-y divide-drop/10 overflow-hidden rounded-xl border border-drop/15 bg-paper">
                      {setup.stations.map((station) => (
                        <BoardRow key={station.id} station={station} date={date} duration={duration} currency={currency} gameId={gameId} />
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>

        {/* game list */}
        {games.length > 0 && (
          <aside className="h-fit rounded-xl border border-drop/15 bg-paper p-4 lg:sticky lg:top-6">
            <h2 className="font-heading font-semibold">Game (optional)</h2>
            <p className="mt-1 text-sm text-muted-foreground">Tell us what to load up. You can also decide at the venue.</p>
            <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-1" role="radiogroup" aria-label="Game">
              {[{ id: "", title: "Decide at the venue", genre: null as string | null }, ...games].map((g) => {
                const active = (gameId ?? "") === g.id;
                return (
                  <li key={g.id || "none"}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setGameId(g.id || null)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-volt",
                        active ? "bg-volt-soft font-semibold" : "hover:bg-surface-2",
                      )}
                    >
                      <span className={cn("grid size-4 shrink-0 place-items-center rounded-full border-2", active ? "border-volt" : "border-drop/30")}>
                        {active && <span className="size-2 rounded-full bg-volt" />}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{g.title}</span>
                      {g.genre && <span className="shrink-0 text-xs font-normal text-muted-foreground">{g.genre}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>
        )}
      </main>
    </div>
  );
}

function BoardRow({
  station,
  date,
  duration,
  currency,
  gameId,
}: {
  station: ConceptStation;
  date: string;
  duration: number;
  currency: string;
  gameId: string | null;
}) {
  const router = useRouter();
  const { loading, failed, data } = useAvailability(station.id, date, duration);

  return (
    <div className="grid gap-2 p-3 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center sm:gap-4">
      <div className="flex items-baseline justify-between gap-2 sm:block">
        <p className="font-semibold">{station.name}</p>
        <p className="text-xs text-muted-foreground">
          {station.capacity === 1 ? "1 player" : `Up to ${station.capacity}`} ·{" "}
          {station.hourlyRate === null ? "price at venue" : `${formatMoney(station.hourlyRate, currency)}/h`}
        </p>
      </div>
      <div className="flex min-h-10 items-center gap-1.5 overflow-x-auto pb-1" aria-live="polite">
        {loading ? (
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Checking…
          </span>
        ) : failed ? (
          <span className="text-sm text-destructive">Could not load times.</span>
        ) : data && !data.open ? (
          <span className="text-sm text-muted-foreground">{data.reason}</span>
        ) : (
          data?.slots.map((slot) =>
            slot.available ? (
              <button
                key={slot.startMinutes}
                type="button"
                onClick={() => router.push(bookHref({ slug: station.slug, date, duration, start: slot.startMinutes, gameId }))}
                className="h-9 shrink-0 rounded-md bg-mint px-2.5 font-mono text-xs font-semibold transition-colors outline-none hover:bg-drop hover:text-paper focus-visible:ring-3 focus-visible:ring-volt"
              >
                {slot.label.replace(":00", "").replace(" ", "")}
              </button>
            ) : (
              <span
                key={slot.startMinutes}
                aria-label={`${slot.label} taken`}
                className="grid h-9 shrink-0 place-items-center rounded-md bg-drop/10 px-2.5 font-mono text-xs text-muted-foreground line-through"
              >
                {slot.label.replace(":00", "").replace(" ", "")}
              </span>
            ),
          )
        )}
      </div>
    </div>
  );
}
