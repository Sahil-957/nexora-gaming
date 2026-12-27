"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Flag, Gamepad2, HelpCircle, Loader2, Sofa, Users } from "lucide-react";
import { GameCover } from "@/components/site/game-cover";
import { CouchArt, RacingArt } from "@/components/site/setup-art";
import { formatMoney } from "@/lib/format";
import { durationLabel } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ConceptData } from "./data";
import { bookHref, useAvailability } from "./use-availability";

/**
 * Concept "Game Menu": the page works like a game-select screen. A row of
 * game tiles runs across the top, the highlighted game fills the stage, and
 * a dock along the bottom holds the whole booking: setup, day, length, time.
 */
export function ConsoleConcept({ venue, area, setups, dates, durations, currency, games }: ConceptData) {
  const router = useRouter();
  const [gameId, setGameId] = useState<string | null>(games[0]?.id ?? null);
  const game = games.find((g) => g.id === gameId) ?? null;
  const [setupKey, setSetupKey] = useState(setups[0]?.key ?? "couch");
  const setup = setups.find((s) => s.key === setupKey) ?? setups[0];
  const [stationId, setStationId] = useState<string | null>(null);
  const station = setup?.stations.find((s) => s.id === stationId) ?? setup?.stations[0];
  const [date, setDate] = useState(() => dates.find((d) => !d.closed)?.date ?? dates[0].date);
  const [duration, setDuration] = useState(durations[0]);

  return (
    <div className="flex min-h-svh flex-col bg-gradient-to-b from-volt-soft via-ink to-ink text-drop">
      <header className="flex items-center justify-between gap-4 px-5 py-4 sm:px-10">
        <Link href="/concepts" className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/nexora-logo.jpg" alt="" className="size-9 rounded-full" />
          <span className="font-heading text-lg font-semibold">{venue}</span>
        </Link>
        <nav className="flex items-center gap-1 rounded-full bg-paper/70 p-1 text-sm backdrop-blur">
          <span className="rounded-full bg-drop px-4 py-1.5 font-medium text-paper">Play</span>
          <Link href="/pricing" className="rounded-full px-4 py-1.5 hover:bg-paper">
            Pricing
          </Link>
          <Link href="/contact" className="hidden rounded-full px-4 py-1.5 hover:bg-paper sm:block">
            Find us
          </Link>
          <Link href="/account" className="rounded-full px-4 py-1.5 hover:bg-paper">
            Account
          </Link>
        </nav>
      </header>

      {/* game row */}
      <div className="px-5 pt-2 sm:px-10">
        <p className="mb-3 text-xs font-semibold tracking-[0.2em] text-muted-foreground uppercase">Choose your game</p>
        <ul className="flex items-end gap-3 overflow-x-auto pb-3" aria-label="Games">
          <li className="shrink-0">
            <button
              type="button"
              aria-pressed={gameId === null}
              onClick={() => setGameId(null)}
              className={cn(
                "grid place-items-center rounded-2xl bg-paper text-muted-foreground transition-all duration-200 outline-none focus-visible:ring-4 focus-visible:ring-volt",
                gameId === null ? "size-24 text-drop shadow-xl ring-4 ring-drop sm:size-28" : "size-16 opacity-80 hover:opacity-100 sm:size-20",
              )}
            >
              <HelpCircle className="size-7" aria-hidden />
              <span className="sr-only">Decide at the venue</span>
            </button>
          </li>
          {games.map((g) => {
            const active = g.id === gameId;
            return (
              <li key={g.id} className="shrink-0">
                <button
                  type="button"
                  aria-pressed={active}
                  aria-label={g.title}
                  onClick={() => setGameId(g.id)}
                  className={cn(
                    "block overflow-hidden rounded-2xl transition-all duration-200 outline-none focus-visible:ring-4 focus-visible:ring-volt",
                    active ? "size-24 shadow-xl ring-4 ring-drop sm:size-28" : "size-16 opacity-80 hover:opacity-100 sm:size-20",
                  )}
                >
                  <GameCover title={g.title} genre={null} coverImageUrl={g.coverImageUrl} className="!aspect-square h-full w-full rounded-none [&_*]:!text-[0px]" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* stage */}
      <div className="grid flex-1 items-center gap-8 px-5 py-6 sm:px-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div key={gameId ?? "none"} className="animate-in duration-300 fade-in slide-in-from-left-4">
          <p className="text-sm font-semibold tracking-[0.2em] text-volt uppercase">
            {game ? (game.genre ?? "PS5 game") : `PS5 gaming · Racing sim${area ? ` · ${area}` : ""}`}
          </p>
          <h1 className="mt-2 max-w-3xl font-heading text-5xl leading-[0.95] font-bold text-balance sm:text-7xl">
            {game ? game.title : "Decide when you get here."}
          </h1>
          <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-muted-foreground">
            {game && (
              <span className="inline-flex items-center gap-2">
                <Users className="size-4" aria-hidden />
                {game.minPlayers === game.maxPlayers ? `${game.maxPlayers} player` : `${game.minPlayers}–${game.maxPlayers} players`}
              </span>
            )}
            <span className="inline-flex items-center gap-2">
              <Gamepad2 className="size-4" aria-hidden />
              {game ? "We will have it ready for your session" : "Pick any game from the shelf at the venue"}
            </span>
          </p>
        </div>
        {setup && (
          <div key={setup.key} className="hidden animate-in rounded-3xl bg-paper/70 p-4 backdrop-blur duration-300 fade-in lg:block">
            {setup.kind === "racing" ? <RacingArt className="w-full" /> : <CouchArt className="w-full" />}
          </div>
        )}
      </div>

      {/* booking dock */}
      {!setup || !station ? (
        <p className="m-5 rounded-3xl bg-paper p-6 text-center text-muted-foreground sm:m-10">Online booking is not open yet.</p>
      ) : (
        <div className="sticky bottom-0 z-40 m-3 rounded-[1.75rem] bg-drop p-3 text-paper shadow-2xl sm:m-6 sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div role="tablist" aria-label="Setup" className="flex rounded-full bg-paper/10 p-1">
              {setups.map((s) => {
                const active = s.key === setup.key;
                const Icon = s.kind === "racing" ? Flag : Sofa;
                return (
                  <button
                    key={s.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setSetupKey(s.key);
                      setStationId(null);
                    }}
                    className={cn(
                      "inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-sun",
                      active ? "bg-sun text-drop" : "text-paper/80 hover:text-paper",
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                    {s.label}
                  </button>
                );
              })}
            </div>
            {setup.stations.length > 1 && (
              <DockSelect label="Station" value={station.id} onChange={setStationId}>
                {setup.stations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </DockSelect>
            )}
            <DockSelect label="Day" value={date} onChange={setDate}>
              {dates.map((d) => (
                <option key={d.date} value={d.date} disabled={d.closed}>
                  {d.label}
                </option>
              ))}
            </DockSelect>
            <DockSelect label="Length" value={String(duration)} onChange={(v) => setDuration(Number(v))}>
              {durations.map((d) => (
                <option key={d} value={d}>
                  {durationLabel(d)}
                </option>
              ))}
            </DockSelect>
            <span className="ml-auto hidden text-sm text-paper/70 md:block">
              {station.hourlyRate === null ? "Price at the venue" : `${formatMoney(station.hourlyRate, currency)} / hour`}
            </span>
          </div>
          <DockTimes
            stationId={station.id}
            date={date}
            duration={duration}
            onPick={(start) => router.push(bookHref({ slug: station.slug, date, duration, start, gameId }))}
          />
        </div>
      )}
    </div>
  );
}

function DockSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex h-11 items-center gap-2 rounded-full bg-paper/10 pr-2 pl-4 text-sm">
      <span className="text-paper/60">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 cursor-pointer rounded-full bg-transparent pr-1 font-semibold text-paper outline-none focus-visible:ring-3 focus-visible:ring-sun [&>option]:text-black"
      >
        {children}
      </select>
    </label>
  );
}

function DockTimes({
  stationId,
  date,
  duration,
  onPick,
}: {
  stationId: string;
  date: string;
  duration: number;
  onPick: (start: number) => void;
}) {
  const { loading, failed, data } = useAvailability(stationId, date, duration);
  const free = data?.open ? data.slots.filter((s) => s.available) : [];
  return (
    <div className="mt-3 flex min-h-11 items-center gap-2 overflow-x-auto" aria-live="polite" aria-label="Free start times">
      {loading ? (
        <p className="flex items-center gap-2 px-2 text-sm text-paper/70">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Checking the schedule…
        </p>
      ) : failed ? (
        <p className="px-2 text-sm text-coral">Could not load times. Try again.</p>
      ) : data && !data.open ? (
        <p className="px-2 text-sm text-paper/70">{data.reason}</p>
      ) : free.length === 0 ? (
        <p className="px-2 text-sm text-paper/70">Fully booked for this length. Try another day or a shorter session.</p>
      ) : (
        <>
          <span className="shrink-0 px-2 text-xs font-semibold tracking-[0.15em] text-paper/60 uppercase">Start at</span>
          {free.map((slot) => (
            <button
              key={slot.startMinutes}
              type="button"
              onClick={() => onPick(slot.startMinutes)}
              className="h-11 shrink-0 rounded-full bg-paper px-5 text-sm font-semibold text-drop transition-colors outline-none hover:bg-mint focus-visible:ring-3 focus-visible:ring-sun"
            >
              {slot.label}
            </button>
          ))}
        </>
      )}
    </div>
  );
}
