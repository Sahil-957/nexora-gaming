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
 * Concept "Floor Plan": a drawn, top-down view of the room. Tap a couch or
 * the racing rig on the plan and its free times open beside it. The plan is a
 * diagram for choosing a station, not a measured drawing of the venue.
 */
export function FloorConcept({ venue, area, headline, setups, dates, durations, currency, games }: ConceptData) {
  const stations = setups.flatMap((s) => s.stations.map((station) => ({ station, racing: s.kind === "racing" })));
  const [stationId, setStationId] = useState(stations[0]?.station.id ?? "");
  const chosen = stations.find((s) => s.station.id === stationId) ?? stations[0];
  const [date, setDate] = useState(() => firstOpen(dates));
  const [duration, setDuration] = useState(durations[0]);
  const [gameId, setGameId] = useState("");

  return (
    <div className="min-h-svh bg-ink text-drop">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Link href="/concepts" className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/nexora-logo.jpg" alt="" className="size-10 rounded-full" />
          <span className="font-heading text-lg font-semibold">{venue}</span>
        </Link>
        <nav className="flex gap-5 text-sm">
          <Link href="/games">Games</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/contact">Find us</Link>
        </nav>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-5 pb-16 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div>
          <p className="text-sm text-muted-foreground">PS5 gaming · Racing sim{area ? ` · ${area}` : ""}</p>
          <h1 className="font-heading text-4xl leading-tight font-bold sm:text-5xl">{headline}</h1>
          <p className="mt-2 text-muted-foreground">Tap your spot in the room.</p>

          {/* the room */}
          <div className="relative mt-6 rounded-[2rem] border-[6px] border-drop bg-paper p-5 sm:p-8">
            <span className="absolute -top-[6px] left-10 h-[6px] w-20 bg-paper" aria-hidden />
            <span className="absolute -top-7 left-10 text-xs text-muted-foreground">Entrance</span>
            <div className="bg-grid absolute inset-0 rounded-[1.6rem] opacity-60" aria-hidden />
            <ul className="relative grid grid-cols-2 gap-4 sm:gap-6">
              {stations.map(({ station, racing }) => (
                <li key={station.id} className={cn(racing && stations.length % 2 === 0 ? "" : "", racing && "col-span-2 sm:col-span-1")}>
                  <Spot station={station} racing={racing} active={station.id === chosen?.station.id} date={date} duration={duration} onSelect={() => setStationId(station.id)} />
                </li>
              ))}
            </ul>
            <p className="relative mt-5 flex gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="size-3 rounded-full bg-mint" /> Has free times
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-3 rounded-full bg-coral" /> Full that day
              </span>
            </p>
          </div>
        </div>

        {!chosen ? (
          <p className="self-center text-muted-foreground">Online booking is not open yet.</p>
        ) : (
          <aside className="h-fit rounded-[2rem] bg-paper p-6 shadow-xl lg:sticky lg:top-6 lg:mt-24">
            <p className="text-sm text-muted-foreground">You picked</p>
            <h2 className="font-heading text-2xl font-bold">{chosen.station.name}</h2>
            <p className="text-sm text-muted-foreground">
              {chosen.station.capacity === 1 ? "1 player" : `Up to ${chosen.station.capacity} players`} ·{" "}
              {chosen.station.hourlyRate === null ? "price at the venue" : `${formatMoney(chosen.station.hourlyRate, currency)} an hour`}
            </p>
            <div className="mt-5 grid gap-3">
              <div className="grid grid-cols-2 gap-3">
                <Select label="Day" value={date} onChange={setDate}>
                  {dates.map((d) => (
                    <option key={d.date} value={d.date} disabled={d.closed}>
                      {d.label}
                    </option>
                  ))}
                </Select>
                <Select label="Length" value={String(duration)} onChange={(v) => setDuration(Number(v))}>
                  {durations.map((d) => (
                    <option key={d} value={d}>
                      {durationLabel(d)}
                    </option>
                  ))}
                </Select>
              </div>
              {games.length > 0 && (
                <Select label="Game (optional)" value={gameId} onChange={setGameId}>
                  <option value="">Decide at the venue</option>
                  {games.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
                </Select>
              )}
            </div>
            <p className="mt-5 mb-2 text-sm font-semibold">Free start times</p>
            <FreeTimes
              station={chosen.station}
              date={date}
              duration={duration}
              gameId={gameId || null}
              limit={12}
              className="grid grid-cols-3 gap-2"
              buttonClassName="h-10 rounded-xl border-2 border-drop text-sm font-semibold transition-colors hover:bg-mint"
            />
          </aside>
        )}
      </main>
    </div>
  );
}

function Spot({
  station,
  racing,
  active,
  date,
  duration,
  onSelect,
}: {
  station: ConceptStation;
  racing: boolean;
  active: boolean;
  date: string;
  duration: number;
  onSelect: () => void;
}) {
  const { data } = useAvailability(station.id, date, duration);
  const free = data?.open ? data.slots.filter((s) => s.available).length : null;
  const Icon = racing ? Flag : Sofa;

  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={cn(
        "relative block w-full rounded-3xl border-[3px] p-4 text-left transition-all outline-none focus-visible:ring-4 focus-visible:ring-volt",
        active ? "-translate-y-1 border-drop bg-sun shadow-[0_6px_0_0_var(--drop)]" : "border-drop/25 bg-surface-2 hover:border-drop",
      )}
    >
      {/* top-down furniture: a screen bar, then the couch or the rig */}
      <span className="mx-auto block h-2 w-3/5 rounded-full bg-drop" aria-hidden />
      <span className="mt-4 flex justify-center" aria-hidden>
        {racing ? (
          <span className="relative block h-16 w-12 rounded-t-full rounded-b-xl border-[3px] border-drop bg-coral">
            <span className="absolute -top-4 left-1/2 size-6 -translate-x-1/2 rounded-full border-[3px] border-drop bg-paper" />
          </span>
        ) : (
          <span className="block h-12 w-4/5 rounded-2xl border-[3px] border-drop bg-volt">
            <span className="mx-auto mt-3 block h-5 w-11/12 rounded-lg bg-volt-soft" />
          </span>
        )}
      </span>
      <span className="mt-4 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-semibold">
          <Icon className="size-4" aria-hidden />
          {station.name}
        </span>
        {free !== null && (
          <span className="flex items-center gap-1.5 text-xs text-drop/75">
            <span className={cn("size-3 rounded-full", free > 0 ? "bg-mint" : "bg-coral")} />
            {free > 0 ? `${free} free` : "Full"}
          </span>
        )}
      </span>
    </button>
  );
}

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="h-11 rounded-xl border-2 border-drop/20 bg-paper px-3 font-medium outline-none focus-visible:border-volt">
        {children}
      </select>
    </label>
  );
}
