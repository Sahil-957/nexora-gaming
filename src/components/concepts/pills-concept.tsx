"use client";

import Link from "next/link";
import { useState } from "react";
import { Search } from "lucide-react";
import { CouchArt, RacingArt } from "@/components/site/setup-art";
import { formatMoney } from "@/lib/format";
import { durationLabel } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ConceptData } from "./data";
import { firstOpen, FreeTimes } from "./free-times";

/**
 * Concept "Reservation Bar": calm and editorial, like booking a table. One
 * pill-shaped bar (what, when, how long) and a "Find a time" button; the free
 * times for every matching station open underneath.
 */
export function PillsConcept({ venue, area, headline, setups, dates, durations, currency, games }: ConceptData) {
  const [setupKey, setSetupKey] = useState(setups[0]?.key ?? "couch");
  const setup = setups.find((s) => s.key === setupKey) ?? setups[0];
  const [date, setDate] = useState(() => firstOpen(dates));
  const [duration, setDuration] = useState(durations[0]);
  const [gameId, setGameId] = useState<string | null>(null);
  const [shown, setShown] = useState(false);

  const field = "h-12 cursor-pointer rounded-full bg-transparent px-4 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-volt";

  return (
    <div className="min-h-svh bg-paper text-drop">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <Link href="/concepts" className="font-heading text-lg font-semibold tracking-wide">
          {venue}
        </Link>
        <nav className="flex gap-6 text-sm text-muted-foreground">
          <Link href="/games">Games</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/contact">Visit</Link>
          <Link href="/account" className="text-drop">
            Sign in
          </Link>
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-6 pb-20">
        <div className="pt-10 text-center sm:pt-16">
          <p className="text-sm tracking-[0.25em] text-muted-foreground uppercase">PS5 gaming · Racing sim{area ? ` · ${area}` : ""}</p>
          <h1 className="mx-auto mt-4 max-w-3xl text-5xl leading-[1.05] font-light tracking-tight text-balance sm:text-7xl">{headline}</h1>
          <p className="mx-auto mt-5 max-w-md text-muted-foreground">Reserve the couch or the racing seat in three taps. Pay when you arrive.</p>
        </div>

        {!setup ? (
          <p className="mt-12 text-center text-muted-foreground">Online booking is not open yet.</p>
        ) : (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setShown(true);
              }}
              className="mx-auto mt-10 flex max-w-3xl flex-col gap-1 rounded-[2rem] border border-drop/15 bg-paper p-2 shadow-[0_20px_60px_-20px_rgb(0_0_0/0.25)] sm:flex-row sm:items-center sm:rounded-full"
            >
              <select aria-label="Setup" value={setup.key} onChange={(e) => setSetupKey(e.target.value)} className={cn(field, "flex-1")}>
                {setups.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
              <span className="hidden h-6 w-px bg-drop/15 sm:block" />
              <select aria-label="Day" value={date} onChange={(e) => setDate(e.target.value)} className={cn(field, "flex-1")}>
                {dates.map((d) => (
                  <option key={d.date} value={d.date} disabled={d.closed}>
                    {d.label}
                  </option>
                ))}
              </select>
              <span className="hidden h-6 w-px bg-drop/15 sm:block" />
              <select aria-label="Length" value={duration} onChange={(e) => setDuration(Number(e.target.value))} className={cn(field, "flex-1")}>
                {durations.map((d) => (
                  <option key={d} value={d}>
                    {durationLabel(d)}
                  </option>
                ))}
              </select>
              <button type="submit" className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-drop px-6 text-sm font-semibold text-paper">
                <Search className="size-4" aria-hidden /> Find a time
              </button>
            </form>

            {shown && (
              <div className="mx-auto mt-6 grid max-w-3xl animate-in gap-5 duration-300 fade-in slide-in-from-top-2">
                {setup.stations.map((station) => (
                  <div key={station.id} className="border-t border-drop/10 pt-5">
                    <p className="mb-3 flex items-baseline justify-between gap-3">
                      <span className="font-medium">{station.name}</span>
                      <span className="text-sm text-muted-foreground">
                        {station.hourlyRate === null ? "Price at the venue" : `${formatMoney(station.hourlyRate, currency)} an hour`}
                      </span>
                    </p>
                    <FreeTimes
                      station={station}
                      date={date}
                      duration={duration}
                      gameId={gameId}
                      limit={10}
                      className="flex flex-wrap gap-2"
                      buttonClassName="h-10 rounded-full border border-drop/20 px-4 text-sm font-medium transition-colors hover:border-drop hover:bg-drop hover:text-paper"
                    />
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        <div className="mt-16 grid gap-6 sm:grid-cols-2">
          <figure className="rounded-[2rem] bg-surface-2 p-8">
            <CouchArt className="w-full" />
            <figcaption className="mt-4 text-center text-sm text-muted-foreground">The couch and a PS5, for up to four</figcaption>
          </figure>
          <figure className="rounded-[2rem] bg-surface-2 p-8">
            <RacingArt className="w-full" />
            <figcaption className="mt-4 text-center text-sm text-muted-foreground">The racing sim: wheel, pedals and seat</figcaption>
          </figure>
        </div>

        {games.length > 0 && (
          <section className="mt-16 text-center">
            <h2 className="text-3xl font-light tracking-tight">On the shelf</h2>
            <p className="mt-2 text-sm text-muted-foreground">Tap one and we will have it loaded when you arrive.</p>
            <ul className="mx-auto mt-6 flex max-w-3xl flex-wrap justify-center gap-2">
              {games.map((g) => {
                const active = g.id === gameId;
                return (
                  <li key={g.id}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => setGameId(active ? null : g.id)}
                      className={cn(
                        "h-10 rounded-full border px-4 text-sm transition-colors",
                        active ? "border-drop bg-drop text-paper" : "border-drop/20 hover:border-drop",
                      )}
                    >
                      {g.title}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
