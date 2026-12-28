"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, ArrowUpRight, Gauge, Sofa } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { durationLabel } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ConceptData, ConceptSetup } from "./data";
import { firstOpen, FreeTimes } from "./free-times";
import { bookHref } from "./use-availability";

const label = "font-mono text-[0.68rem] tracking-[0.22em] uppercase text-muted-foreground";
const focus = "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt";

function chip(active: boolean) {
  return cn(
    "h-10 rounded-md border px-3.5 text-sm font-medium tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-35",
    focus,
    active ? "border-drop bg-drop text-paper" : "border-line bg-paper hover:border-drop",
  );
}

/** Weekday, day number and month of a YYYY-MM-DD date, the same on server and browser. */
function dayParts(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  const part = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-GB", { timeZone: "UTC", ...o });
  return { weekday: part({ weekday: "short" }), day: part({ day: "2-digit" }), month: part({ month: "short" }) };
}

function fromRate(setup: ConceptSetup, currency: string) {
  const rates = setup.stations.map((s) => s.hourlyRate).filter((r): r is number => r !== null);
  return rates.length ? `${formatMoney(Math.min(...rates), currency)} / hour` : "Rate at the venue";
}

/**
 * Concept "Race Ticket", premium version. The whole page is built around one
 * session pass: you fill it in on the left, the dark stub on the right fills
 * up as you choose, and "Continue" takes the held time to the booking page.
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
  const stationCount = setups.reduce((n, s) => n + s.stations.length, 0);

  const toTicket = () => document.getElementById("pass")?.scrollIntoView({ behavior: "smooth", block: "start" });
  const go = () => {
    if (station && time) router.push(bookHref({ slug: station.slug, date, duration, start: time.start, gameId: gameId || null }));
  };
  const chooseSetup = (key: string) => {
    setSetupKey(key);
    setStationId(null);
  };

  return (
    <div className="tk min-h-svh font-sans">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link href="/concepts" className={cn("flex items-center gap-3", focus)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/nexora-logo.jpg" alt="" className="size-9 rounded-full" />
            <span className="font-heading text-xl font-bold tracking-wide uppercase italic">{venue}</span>
          </Link>
          <nav className="flex items-center gap-6 text-sm">
            <Link href="/games" className="hidden hover:text-volt sm:block">Games</Link>
            <Link href="/pricing" className="hidden hover:text-volt sm:block">Pricing</Link>
            <Link href="/contact" className="hidden hover:text-volt sm:block">Visit</Link>
            <button type="button" onClick={toTicket} className={cn("h-9 rounded-md bg-drop px-4 text-sm font-medium text-paper hover:bg-volt", focus)}>
              Book a session
            </button>
          </nav>
        </div>
      </header>

      <main>
        {/* hero */}
        <section className="mx-auto max-w-6xl px-5 pt-12 sm:px-8 sm:pt-20">
          <p className={label}>
            <span className="text-volt">●</span> PS5 lounge · Racing simulator{area ? ` · ${area}` : ""}
          </p>
          <h1 className="mt-5 font-heading text-[clamp(3.6rem,12vw,10rem)] leading-[0.82] font-extrabold tracking-tight text-balance uppercase italic">
            {headline}
          </h1>
          <div className="mt-8 grid gap-6 border-t border-line pt-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <p className="max-w-md text-base leading-relaxed text-muted-foreground">
              Private couch setups with a PS5 and a full racing simulator. Reserve the exact hour you want; the times below are live.
            </p>
            <dl className="flex gap-10">
              <Stat value={String(stationCount).padStart(2, "0")} term="Stations" />
              <Stat value={String(games.length).padStart(2, "0")} term="Games" />
              <Stat value={String(dates.filter((d) => !d.closed).length).padStart(2, "0")} term="Days open to book" />
            </dl>
          </div>
        </section>

        {/* the pass */}
        <section id="pass" className="mx-auto max-w-6xl scroll-mt-6 px-5 pt-12 sm:px-8">
          {!setup || !station ? (
            <div className="rounded-xl border border-line bg-paper p-10 text-center">
              <p className="font-heading text-3xl font-bold uppercase italic">Online booking opens soon</p>
              <p className="mt-2 text-sm text-muted-foreground">Walk in or contact the venue to reserve a session.</p>
            </div>
          ) : (
            <div className="relative flex flex-col overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_40px_80px_-40px_oklch(0.17_0.006_280/35%)] lg:flex-row">
              <div className="min-w-0 flex-1 p-6 sm:p-10">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="font-heading text-3xl font-bold uppercase italic sm:text-4xl">Session pass</h2>
                  <p className={label}>Fill in · 5 steps</p>
                </div>

                <Step n="01" title="Setup">
                  <div className="grid gap-3 sm:grid-cols-2">
                    {setups.map((s) => {
                      const active = s.key === setup.key;
                      const Icon = s.kind === "racing" ? Gauge : Sofa;
                      return (
                        <button
                          key={s.key}
                          type="button"
                          aria-pressed={active}
                          onClick={() => chooseSetup(s.key)}
                          className={cn(
                            "flex items-start gap-4 rounded-lg border p-4 text-left transition-colors",
                            focus,
                            active ? "border-drop bg-drop text-paper" : "border-line hover:border-drop",
                          )}
                        >
                          <Icon className="mt-0.5 size-6 shrink-0" strokeWidth={1.5} aria-hidden />
                          <span className="grid gap-0.5">
                            <span className="font-heading text-2xl leading-none font-bold uppercase italic">{s.label}</span>
                            <span className={cn("text-sm", active ? "text-paper/70" : "text-muted-foreground")}>{s.blurb}</span>
                            <span className="mt-2 font-mono text-xs tracking-wider uppercase">{fromRate(s, currency)}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {setup.stations.length > 1 && (
                    <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Station">
                      {setup.stations.map((s) => (
                        <button key={s.id} type="button" aria-pressed={s.id === station.id} onClick={() => setStationId(s.id)} className={chip(s.id === station.id)}>
                          {s.name}
                        </button>
                      ))}
                    </div>
                  )}
                </Step>

                <Step n="02" title="Day">
                  <div className="grid grid-cols-5 gap-2" role="group" aria-label="Day">
                    {dates.map((d) => {
                      const p = dayParts(d.date);
                      const active = d.date === date;
                      return (
                        <button
                          key={d.date}
                          type="button"
                          disabled={d.closed}
                          aria-pressed={active}
                          aria-label={d.label}
                          onClick={() => setDate(d.date)}
                          className={cn(
                            "grid justify-items-center gap-0.5 rounded-lg border py-3 transition-colors disabled:cursor-not-allowed disabled:opacity-35",
                            focus,
                            active ? "border-drop bg-drop text-paper" : "border-line hover:border-drop",
                          )}
                        >
                          <span className="font-mono text-[0.65rem] tracking-[0.18em] uppercase opacity-70">{p.weekday}</span>
                          <span className="font-heading text-3xl leading-none font-bold italic tabular-nums">{p.day}</span>
                          <span className="font-mono text-[0.65rem] tracking-[0.18em] uppercase opacity-70">{d.closed ? "Closed" : p.month}</span>
                        </button>
                      );
                    })}
                  </div>
                </Step>

                <Step n="03" title="Length">
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Length">
                    {durations.map((d) => (
                      <button key={d} type="button" aria-pressed={d === duration} onClick={() => setDuration(d)} className={chip(d === duration)}>
                        {durationLabel(d)}
                      </button>
                    ))}
                  </div>
                </Step>

                <Step n="04" title="Start time">
                  <FreeTimes
                    station={station}
                    date={date}
                    duration={duration}
                    selected={time?.start ?? null}
                    onPick={(start, l) => setPick({ key: pickKey, start, label: l })}
                    className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6"
                    buttonClassName={chip(false)}
                    selectedClassName="!border-drop !bg-drop !text-paper"
                  />
                </Step>

                {games.length > 0 && (
                  <Step n="05" title="Game" note="Optional">
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Game">
                      <button type="button" aria-pressed={gameId === ""} onClick={() => setGameId("")} className={chip(gameId === "")}>
                        Decide at the venue
                      </button>
                      {games.map((g) => (
                        <button key={g.id} type="button" aria-pressed={g.id === gameId} onClick={() => setGameId(g.id)} className={chip(g.id === gameId)}>
                          {g.title}
                        </button>
                      ))}
                    </div>
                  </Step>
                )}
              </div>

              {/* stub */}
              <div className="relative flex flex-col gap-8 bg-drop p-6 text-paper sm:p-10 lg:w-[22rem]">
                {/* perforation: a dashed line with a notch at each end */}
                <div aria-hidden className="absolute inset-x-0 top-0 border-t border-dashed border-paper/30 lg:inset-x-auto lg:inset-y-0 lg:left-0 lg:border-t-0 lg:border-l" />
                <span aria-hidden className="absolute -top-3 -left-3 size-6 rounded-full bg-ink lg:-top-3 lg:-left-3" />
                <span aria-hidden className="absolute -top-3 -right-3 size-6 rounded-full bg-ink lg:top-auto lg:right-auto lg:-bottom-3 lg:-left-3" />

                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-heading text-2xl leading-none font-bold tracking-wide uppercase italic">{venue}</p>
                    <p className="mt-1 font-mono text-[0.65rem] tracking-[0.22em] text-paper/50 uppercase">Admit · {setup.label}</p>
                  </div>
                  <p className="font-mono text-[0.65rem] tracking-[0.22em] text-paper/50 uppercase">No. {date.slice(2).replaceAll("-", "")}</p>
                </div>

                <div>
                  <p className="font-mono text-[0.65rem] tracking-[0.22em] text-paper/50 uppercase">Start</p>
                  <p key={time?.label ?? "none"} className={cn("font-heading text-7xl leading-none font-extrabold italic tabular-nums animate-in fade-in slide-in-from-bottom-1", time ? "tk-hi" : "text-paper/25")}>
                    {time ? time.label : "--:--"}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-x-6 gap-y-5">
                  <Field term="Date" value={day?.label ?? ""} />
                  <Field term="Length" value={durationLabel(duration)} />
                  <Field term="Station" value={station.name} />
                  <Field term="Game" value={game?.title ?? "Open"} />
                  <Field term="Rate" value={station.hourlyRate === null ? "At the venue" : `${formatMoney(station.hourlyRate, currency)} / hour`} />
                  <Field term="Guests" value={`Up to ${station.capacity}`} />
                </dl>

                <div className="mt-auto grid gap-4">
                  <div aria-hidden className="tk-barcode h-10 text-paper/70" />
                  <button
                    type="button"
                    disabled={!time}
                    onClick={go}
                    className={cn("inline-flex h-13 items-center justify-center gap-2 rounded-md bg-paper px-5 text-sm font-semibold text-drop transition-colors hover:bg-(--tk-hi) disabled:bg-paper/10 disabled:text-paper/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper outline-none")}
                  >
                    {time ? "Continue to confirm" : "Choose a start time"} <ArrowRight className="size-4" aria-hidden />
                  </button>
                  <p className="text-xs leading-relaxed text-paper/50">The final price is shown before you confirm.</p>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* the two setups */}
        {setups.length > 0 && (
          <section className="mx-auto max-w-6xl px-5 pt-24 sm:px-8 sm:pt-32">
            <SectionHead n="A" title="Two ways to play" />
            <div className="mt-8 grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-2">
              {setups.map((s, i) => {
                const Icon = s.kind === "racing" ? Gauge : Sofa;
                return (
                  <article key={s.key} className="flex flex-col gap-10 bg-paper p-8 sm:p-10">
                    <div className="flex items-start justify-between">
                      <span className="font-heading text-7xl leading-none font-extrabold text-drop/10 italic">0{i + 1}</span>
                      <Icon className="size-8 text-volt" strokeWidth={1.25} aria-hidden />
                    </div>
                    <div>
                      <h3 className="font-heading text-5xl leading-none font-extrabold uppercase italic">{s.label}</h3>
                      <p className="mt-3 max-w-sm text-muted-foreground">
                        {s.kind === "racing"
                          ? "A proper race seat with wheel and pedals. Sit in, strap up and chase your lap time."
                          : "Your own sofa, a big screen and controllers for the group. Bring friends or play solo."}
                      </p>
                    </div>
                    <dl className="grid grid-cols-2 gap-6 border-t border-line pt-6">
                      <Spec term={s.stations.length === 1 ? "Station" : "Stations"} value={String(s.stations.length)} />
                      <Spec term="From" value={fromRate(s, currency)} />
                    </dl>
                    <button
                      type="button"
                      onClick={() => {
                        chooseSetup(s.key);
                        toTicket();
                      }}
                      className={cn("inline-flex items-center gap-2 self-start border-b border-drop pb-1 text-sm font-semibold hover:border-volt hover:text-volt", focus)}
                    >
                      Book {s.label.toLowerCase()} <ArrowUpRight className="size-4" aria-hidden />
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* library */}
        {games.length > 0 && (
          <section className="mx-auto max-w-6xl px-5 pt-24 sm:px-8 sm:pt-32">
            <SectionHead n="B" title="The library" aside={<Link href="/games" className={cn("text-sm font-semibold hover:text-volt", focus)}>All games →</Link>} />
            <ul className="mt-8 grid gap-x-12 border-t border-line md:grid-cols-2">
              {games.map((g, i) => (
                <li key={g.id} className="border-b border-line">
                  <button
                    type="button"
                    onClick={() => {
                      setGameId(g.id);
                      toTicket();
                    }}
                    className={cn("group grid w-full grid-cols-[2.5rem_minmax(0,1fr)_auto] items-baseline gap-3 py-4 text-left", focus)}
                  >
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                    <span className="truncate font-heading text-2xl font-bold uppercase italic transition-colors group-hover:text-volt">{g.title}</span>
                    <span className="font-mono text-[0.68rem] tracking-[0.15em] text-muted-foreground uppercase">
                      {g.genre ? `${g.genre} · ` : ""}
                      {g.minPlayers === g.maxPlayers ? g.maxPlayers : `${g.minPlayers}–${g.maxPlayers}`}P
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-muted-foreground">Select a title to add it to your pass.</p>
          </section>
        )}

        {/* how it works */}
        <section className="mx-auto max-w-6xl px-5 pt-24 pb-24 sm:px-8 sm:pt-32 sm:pb-32">
          <SectionHead n="C" title="How it works" />
          <ol className="mt-8 grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-3">
            {[
              ["Fill in your pass", "Choose the setup, the day and how long you want to play."],
              ["Hold a live time", "Only times that are really free are offered, so there are no clashes."],
              ["Arrive and play", "Confirm with your details, show up, and your station is ready."],
            ].map(([t, d], i) => (
              <li key={t} className="bg-paper p-8">
                <p className="font-mono text-xs text-volt">0{i + 1}</p>
                <p className="mt-6 font-heading text-3xl leading-none font-bold uppercase italic">{t}</p>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{d}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="bg-drop text-paper">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-12 pb-28 sm:flex-row sm:items-end sm:justify-between sm:px-8 lg:pb-12">
          <div>
            <p className="font-heading text-5xl leading-none font-extrabold uppercase italic">{venue}</p>
            <p className="mt-2 font-mono text-[0.68rem] tracking-[0.22em] text-paper/50 uppercase">PS5 lounge · Racing simulator{area ? ` · ${area}` : ""}</p>
          </div>
          <nav className="flex gap-6 text-sm text-paper/70">
            <Link href="/games" className="hover:text-paper">Games</Link>
            <Link href="/pricing" className="hover:text-paper">Pricing</Link>
            <Link href="/contact" className="hover:text-paper">Visit</Link>
            <Link href="/concepts" className="hover:text-paper">All concepts</Link>
          </nav>
        </div>
      </footer>

      {/* phone: the held time stays in reach */}
      {station && time && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-paper/15 bg-drop p-3 text-paper lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-sm">
              <span className="tk-hi font-semibold">{time.label}</span> · {day?.label} · {durationLabel(duration)}
            </p>
            <button type="button" onClick={go} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-md bg-paper px-4 text-sm font-semibold text-drop">
              Continue <ArrowRight className="size-4" aria-hidden />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Step({ n, title, note, children }: { n: string; title: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="mt-8 border-t border-line pt-5">
      <p className="mb-3 flex items-baseline gap-3">
        <span className="font-mono text-xs text-volt">{n}</span>
        <span className="text-sm font-semibold">{title}</span>
        {note && <span className="text-xs text-muted-foreground">{note}</span>}
      </p>
      {children}
    </div>
  );
}

function SectionHead({ n, title, aside }: { n: string; title: string; aside?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4">
      <div>
        <p className={label}>
          <span className="text-volt">{n}</span> / Nexora
        </p>
        <h2 className="mt-2 font-heading text-5xl leading-[0.9] font-extrabold uppercase italic sm:text-7xl">{title}</h2>
      </div>
      {aside}
    </div>
  );
}

function Stat({ value, term }: { value: string; term: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="mt-1 font-mono text-[0.65rem] tracking-[0.18em] text-muted-foreground uppercase">{term}</dt>
      <dd className="font-heading text-5xl leading-none font-extrabold italic tabular-nums">{value}</dd>
    </div>
  );
}

function Spec({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className={label}>{term}</dt>
      <dd className="mt-1 text-lg font-semibold">{value}</dd>
    </div>
  );
}

function Field({ term, value }: { term: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="font-mono text-[0.65rem] tracking-[0.22em] text-paper/50 uppercase">{term}</dt>
      <dd className="mt-1 truncate text-sm font-medium">{value}</dd>
    </div>
  );
}
