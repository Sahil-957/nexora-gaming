"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { durationLabel } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ConceptData } from "./data";
import { firstOpen, FreeTimes } from "./free-times";
import { bookHref } from "./use-availability";

/**
 * Concept "Race Ticket": the booking is a ticket you fill in. Choices sit on
 * the left; the tear-off stub on the right fills up as you choose, and
 * "Claim this ticket" takes you to confirm it.
 */
export function TicketConcept({ venue, area, headline, setups, dates, durations, currency, games }: ConceptData) {
  const router = useRouter();
  const [setupKey, setSetupKey] = useState(setups[0]?.key ?? "couch");
  const setup = setups.find((s) => s.key === setupKey) ?? setups[0];
  const [stationId, setStationId] = useState<string | null>(null);
  const station = setup?.stations.find((s) => s.id === stationId) ?? setup?.stations[0];
  const [date, setDate] = useState(() => firstOpen(dates));
  const [duration, setDuration] = useState(durations[0]);
  const [gameId, setGameId] = useState("");
  // The chosen time belongs to one station, day and length; changing any of them clears it.
  const pickKey = `${station?.id}|${date}|${duration}`;
  const [pick, setPick] = useState<{ key: string; start: number; label: string } | null>(null);
  const time = pick?.key === pickKey ? pick : null;
  const day = dates.find((d) => d.date === date);
  const game = games.find((g) => g.id === gameId);

  const opt = (active: boolean) =>
    cn("h-9 border-2 border-drop px-3 font-mono text-xs font-semibold tracking-wide uppercase disabled:opacity-30", active ? "bg-drop text-paper" : "bg-paper hover:bg-sun");

  return (
    <div className="min-h-svh bg-sun text-drop">
      <div className="bg-chequer h-4" aria-hidden />
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
        <Link href="/concepts" className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/nexora-logo.jpg" alt="" className="size-10 rounded-full border-2 border-drop" />
          <span className="font-heading text-lg font-bold uppercase">{venue}</span>
        </Link>
        <nav className="flex gap-5 font-mono text-xs font-semibold tracking-widest uppercase">
          <Link href="/games">Games</Link>
          <Link href="/pricing">Prices</Link>
          <Link href="/contact">Find us</Link>
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-5 pb-16">
        <p className="font-mono text-xs font-semibold tracking-[0.3em] uppercase">PS5 gaming · Racing sim{area ? ` · ${area}` : ""}</p>
        <h1 className="mt-1 font-heading text-5xl leading-[0.9] font-bold uppercase italic sm:text-8xl">{headline}</h1>

        {!setup || !station ? (
          <p className="mt-10">Online booking is not open yet.</p>
        ) : (
          <div className="mt-8 flex flex-col drop-shadow-[0_10px_0_var(--drop)] lg:flex-row">
            {/* main part of the ticket */}
            <div className="grid flex-1 gap-4 rounded-t-3xl border-[3px] border-drop bg-paper p-5 sm:p-7 lg:rounded-l-3xl lg:rounded-tr-none">
              <p className="font-mono text-xs tracking-[0.3em] text-muted-foreground uppercase">Admit · fill in your ticket</p>
              <Line label="Setup">
                {setups.map((s) => (
                  <button key={s.key} type="button" aria-pressed={s.key === setup.key} onClick={() => { setSetupKey(s.key); setStationId(null); }} className={opt(s.key === setup.key)}>
                    {s.label}
                  </button>
                ))}
              </Line>
              {setup.stations.length > 1 && (
                <Line label="Station">
                  {setup.stations.map((s) => (
                    <button key={s.id} type="button" aria-pressed={s.id === station.id} onClick={() => setStationId(s.id)} className={opt(s.id === station.id)}>
                      {s.name}
                    </button>
                  ))}
                </Line>
              )}
              <Line label="Day">
                {dates.map((d) => (
                  <button key={d.date} type="button" disabled={d.closed} aria-pressed={d.date === date} onClick={() => setDate(d.date)} className={opt(d.date === date)}>
                    {d.label}
                  </button>
                ))}
              </Line>
              <Line label="Length">
                {durations.map((d) => (
                  <button key={d} type="button" aria-pressed={d === duration} onClick={() => setDuration(d)} className={opt(d === duration)}>
                    {durationLabel(d)}
                  </button>
                ))}
              </Line>
              <Line label="Start">
                <FreeTimes
                  station={station}
                  date={date}
                  duration={duration}
                  limit={12}
                  selected={time?.start ?? null}
                  onPick={(start, label) => setPick({ key: pickKey, start, label })}
                  className="flex flex-wrap gap-2"
                  buttonClassName={opt(false)}
                  selectedClassName="!bg-drop !text-paper"
                />
              </Line>
              {games.length > 0 && (
                <Line label="Game">
                  <select value={gameId} onChange={(e) => setGameId(e.target.value)} className="h-9 max-w-full border-2 border-drop bg-paper px-2 font-mono text-xs font-semibold uppercase">
                    <option value="">Decide at the venue</option>
                    {games.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                  </select>
                </Line>
              )}
            </div>

            {/* stub */}
            <div className="relative flex flex-col justify-between gap-5 rounded-b-3xl border-[3px] border-t-0 border-dashed border-drop bg-paper p-5 sm:p-7 lg:w-72 lg:rounded-r-3xl lg:rounded-bl-none lg:border-t-[3px] lg:border-l-0">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 font-mono text-xs uppercase lg:grid-cols-1">
                <Stub term="Station" value={station.name} />
                <Stub term="Day" value={day?.label ?? ""} />
                <Stub term="Time" value={time ? time.label : "— : —"} big />
                <Stub term="Length" value={durationLabel(duration)} />
                <Stub term="Game" value={game?.title ?? "Open"} />
                <Stub term="Rate" value={station.hourlyRate === null ? "At venue" : `${formatMoney(station.hourlyRate, currency)}/h`} />
              </dl>
              <button
                type="button"
                disabled={!time}
                onClick={() => time && router.push(bookHref({ slug: station.slug, date, duration, start: time.start, gameId: gameId || null }))}
                className="inline-flex h-12 items-center justify-center gap-2 bg-drop px-5 font-mono text-sm font-bold tracking-widest text-paper uppercase disabled:opacity-40"
              >
                {time ? "Claim this ticket" : "Pick a start time"} <ArrowRight className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 border-t-2 border-dotted border-drop/30 pt-3 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:items-start">
      <p className="pt-2 font-mono text-xs font-bold tracking-widest uppercase">{label}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

function Stub({ term, value, big }: { term: string; value: string; big?: boolean }) {
  return (
    <div>
      <dt className="tracking-widest text-muted-foreground">{term}</dt>
      <dd className={cn("font-bold", big ? "text-3xl" : "text-sm")}>{value}</dd>
    </div>
  );
}
