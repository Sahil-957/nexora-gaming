"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarPlus, Check, Gamepad2, Home, User } from "lucide-react";
import { GameCover } from "@/components/site/game-cover";
import { CouchArt, RacingArt } from "@/components/site/setup-art";
import { formatMoney } from "@/lib/format";
import { durationLabel } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ConceptData } from "./data";
import { firstOpen, FreeTimes } from "./free-times";

type Tab = "home" | "games" | "book";

/**
 * Concept "Pocket App": the site behaves like a phone app. A bottom tab bar
 * with a raised Book button, full-screen tabs, and big thumb-sized controls.
 * On a desktop it sits in a phone-width column.
 */
export function AppConcept({ venue, area, headline, setups, dates, durations, currency, games }: ConceptData) {
  const [tab, setTab] = useState<Tab>("home");
  const [setupKey, setSetupKey] = useState(setups[0]?.key ?? "couch");
  const setup = setups.find((s) => s.key === setupKey) ?? setups[0];
  const [stationId, setStationId] = useState<string | null>(null);
  const station = setup?.stations.find((s) => s.id === stationId) ?? setup?.stations[0];
  const [date, setDate] = useState(() => firstOpen(dates));
  const [duration, setDuration] = useState(durations[0]);
  const [gameId, setGameId] = useState<string | null>(null);
  const game = games.find((g) => g.id === gameId);

  const chip = (active: boolean) =>
    cn("h-11 shrink-0 rounded-2xl px-4 text-sm font-semibold disabled:opacity-30", active ? "bg-volt text-paper" : "bg-paper");

  return (
    <div className="min-h-svh bg-volt-soft">
      <div className="relative mx-auto flex min-h-svh max-w-md flex-col bg-surface-2 text-drop shadow-2xl">
        <header className="flex items-center justify-between px-5 pt-5">
          <Link href="/concepts" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/nexora-logo.jpg" alt="" className="size-10 rounded-2xl" />
            <span className="leading-tight">
              <span className="block text-xs text-muted-foreground">{area ?? "Welcome to"}</span>
              <span className="block font-heading font-semibold">{venue}</span>
            </span>
          </Link>
          <Link href="/account" aria-label="Account" className="grid size-10 place-items-center rounded-2xl bg-paper">
            <User className="size-5" aria-hidden />
          </Link>
        </header>

        <main className="flex-1 px-5 pt-5 pb-28">
          {tab === "home" && (
            <div className="grid animate-in gap-4 duration-200 fade-in">
              <h1 className="font-heading text-3xl leading-tight font-bold">{headline}</h1>
              {setups.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => {
                    setSetupKey(s.key);
                    setStationId(null);
                    setTab("book");
                  }}
                  className={cn("rounded-3xl p-5 text-left", s.kind === "racing" ? "bg-coral" : "bg-sun")}
                >
                  {s.kind === "racing" ? <RacingArt className="w-full" /> : <CouchArt className="w-full" />}
                  <span className="mt-2 flex items-center justify-between gap-3">
                    <span>
                      <span className="block font-heading text-xl font-bold">{s.label}</span>
                      <span className="block text-sm text-drop/75">{s.blurb}</span>
                    </span>
                    <span className="rounded-full bg-drop px-4 py-2 text-sm font-semibold text-paper">Book</span>
                  </span>
                </button>
              ))}
              {setups.length === 0 && <p className="rounded-3xl bg-paper p-6 text-muted-foreground">Online booking is not open yet.</p>}
            </div>
          )}

          {tab === "games" && (
            <div className="animate-in duration-200 fade-in">
              <h1 className="font-heading text-2xl font-bold">Pick your game</h1>
              <p className="mt-1 text-sm text-muted-foreground">It is added to your booking.</p>
              <ul className="mt-4 grid grid-cols-2 gap-3">
                {games.map((g) => {
                  const active = g.id === gameId;
                  return (
                    <li key={g.id}>
                      <button type="button" aria-pressed={active} aria-label={g.title} onClick={() => setGameId(active ? null : g.id)} className="relative block w-full">
                        <GameCover title={g.title} genre={g.genre} coverImageUrl={g.coverImageUrl} className={cn("rounded-3xl", active && "ring-4 ring-volt")} />
                        {active && (
                          <span className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-volt text-paper">
                            <Check className="size-4" strokeWidth={3} aria-hidden />
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {tab === "book" && setup && station && (
            <div className="grid animate-in gap-5 duration-200 fade-in">
              <h1 className="font-heading text-2xl font-bold">Book a session</h1>
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-paper p-1" role="tablist" aria-label="Setup">
                {setups.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    role="tab"
                    aria-selected={s.key === setup.key}
                    onClick={() => {
                      setSetupKey(s.key);
                      setStationId(null);
                    }}
                    className={cn("h-11 rounded-xl text-sm font-semibold", s.key === setup.key && "bg-drop text-paper")}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              {setup.stations.length > 1 && (
                <Scroller label="Station">
                  {setup.stations.map((s) => (
                    <button key={s.id} type="button" aria-pressed={s.id === station.id} onClick={() => setStationId(s.id)} className={chip(s.id === station.id)}>
                      {s.name}
                    </button>
                  ))}
                </Scroller>
              )}
              <Scroller label="Day">
                {dates.map((d) => (
                  <button key={d.date} type="button" disabled={d.closed} aria-pressed={d.date === date} onClick={() => setDate(d.date)} className={chip(d.date === date)}>
                    {d.label}
                  </button>
                ))}
              </Scroller>
              <Scroller label="Length">
                {durations.map((d) => (
                  <button key={d} type="button" aria-pressed={d === duration} onClick={() => setDuration(d)} className={chip(d === duration)}>
                    {durationLabel(d)}
                  </button>
                ))}
              </Scroller>
              <div>
                <p className="mb-2 text-sm font-semibold">Free times</p>
                <FreeTimes
                  station={station}
                  date={date}
                  duration={duration}
                  gameId={gameId}
                  className="grid grid-cols-3 gap-2"
                  buttonClassName="h-12 rounded-2xl bg-paper text-sm font-semibold active:bg-volt active:text-paper"
                />
              </div>
              <p className="rounded-2xl bg-paper p-4 text-sm text-muted-foreground">
                {station.hourlyRate === null ? "Price at the venue" : `${formatMoney(station.hourlyRate, currency)} an hour`} ·{" "}
                {game ? `playing ${game.title}` : "no game picked yet"}
              </p>
            </div>
          )}
        </main>

        <nav aria-label="Sections" className="sticky bottom-0 z-40 grid grid-cols-4 items-end rounded-t-3xl bg-paper px-3 pt-2 pb-3 shadow-[0_-8px_30px_-12px_rgb(0_0_0/0.25)]">
          <TabButton icon={Home} label="Home" active={tab === "home"} onClick={() => setTab("home")} />
          <TabButton icon={Gamepad2} label="Games" active={tab === "games"} onClick={() => setTab("games")} />
          <button type="button" onClick={() => setTab("book")} aria-current={tab === "book"} className="-mt-8 grid justify-items-center gap-1 text-xs font-semibold">
            <span className="grid size-14 place-items-center rounded-full bg-volt text-paper shadow-lg ring-4 ring-surface-2">
              <CalendarPlus className="size-6" aria-hidden />
            </span>
            Book
          </button>
          <Link href="/account" className="grid justify-items-center gap-1 py-1 text-xs text-muted-foreground">
            <User className="size-5" aria-hidden />
            Bookings
          </Link>
        </nav>
      </div>
    </div>
  );
}

function Scroller({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold">{label}</p>
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1" role="group" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

function TabButton({ icon: Icon, label, active, onClick }: { icon: typeof Home; label: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-current={active} className={cn("grid justify-items-center gap-1 py-1 text-xs", active ? "font-semibold text-volt" : "text-muted-foreground")}>
      <Icon className="size-5" aria-hidden />
      {label}
    </button>
  );
}
