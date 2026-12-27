"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, Gamepad2, Loader2, Users, X } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { durationLabel } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { DayAvailability } from "@/server/services/availability";
import { usePick } from "./pick-context";
import { CouchArt, RacingArt } from "./setup-art";

export type HeroSetup = {
  key: string;
  kind: "couch" | "racing";
  label: string;
  blurb: string;
  stations: { id: string; slug: string; name: string; capacity: number; hourlyRate: number | null }[];
};

type Props = {
  setups: HeroSetup[];
  dates: { date: string; label: string; closed: boolean }[];
  durations: number[];
  currency: string;
  games: { id: string; title: string }[];
};

const SLOT_LIMIT = 8;

/**
 * Booking straight from the hero: choose the couch + PS5 or the racing sim,
 * a day and a length, then tap a start time that is really free. The tap
 * carries everything into the booking page, where the visitor adds their
 * details and confirms.
 */
export function HeroBooker({ setups, dates, durations, currency, games }: Props) {
  const router = useRouter();
  const { gameId, setGameId } = usePick();
  const [setupKey, setSetupKey] = useState(setups[0].key);
  const setup = setups.find((s) => s.key === setupKey) ?? setups[0];
  const [stationBySetup, setStationBySetup] = useState<Record<string, string>>({});
  const station = setup.stations.find((s) => s.id === stationBySetup[setup.key]) ?? setup.stations[0];
  const [date, setDate] = useState(() => dates.find((d) => !d.closed)?.date ?? dates[0].date);
  const [duration, setDuration] = useState(durations[0]);
  const [result, setResult] = useState<{ key: string; data: DayAvailability | null } | null>(null);

  const key = `${station.id}|${date}|${duration}`;
  const current = result?.key === key ? result : null;
  const game = games.find((g) => g.id === gameId) ?? null;

  useEffect(() => {
    const controller = new AbortController();
    const requestKey = `${station.id}|${date}|${duration}`;
    fetch(`/api/availability?stationId=${station.id}&date=${date}&duration=${duration}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((res) => (res.ok ? (res.json() as Promise<DayAvailability>) : null))
      .then((data) => setResult({ key: requestKey, data }))
      .catch((error: unknown) => {
        if ((error as Error).name !== "AbortError") setResult({ key: requestKey, data: null });
      });
    return () => controller.abort();
  }, [station.id, date, duration]);

  const bookHref = (start?: number) => {
    const params = new URLSearchParams({ station: station.slug });
    if (start !== undefined) {
      params.set("date", date);
      params.set("duration", String(duration));
      params.set("start", String(start));
    }
    if (gameId) params.set("game", gameId);
    return `/book?${params}`;
  };

  const free = current?.data?.open ? current.data.slots.filter((s) => s.available) : [];

  return (
    <div id="book" className="scroll-mt-24 rounded-[2rem] border-[3px] border-drop bg-paper shadow-[0_8px_0_0_var(--drop)]">
      {/* setup switch */}
      <div role="tablist" aria-label="Choose your setup" className="grid gap-2 p-3" style={{ gridTemplateColumns: `repeat(${setups.length}, minmax(0, 1fr))` }}>
        {setups.map((s) => {
          const active = s.key === setup.key;
          return (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSetupKey(s.key)}
              className={cn(
                "rounded-2xl border-2 px-3 py-2.5 text-left font-heading text-base font-semibold transition-all outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-4 sm:text-lg",
                active
                  ? cn("border-drop text-drop shadow-[0_4px_0_0_var(--drop)]", s.kind === "racing" ? "bg-coral" : "bg-sun")
                  : "border-drop/15 bg-surface-2 text-muted-foreground hover:-translate-y-0.5 hover:text-foreground",
              )}
            >
              {s.label}
              <span className="block text-xs font-normal opacity-80">{s.blurb}</span>
            </button>
          );
        })}
      </div>

      {/* illustration */}
      <div className="relative mx-3 overflow-hidden rounded-2xl border-2 border-drop/15 bg-surface-2">
        {setup.kind === "racing" && <div aria-hidden className="bg-chequer absolute inset-x-0 top-0 h-3 opacity-80" />}
        <div key={setup.key} className="animate-in px-4 pt-5 duration-300 fade-in slide-in-from-right-6">
          {setup.kind === "racing" ? <RacingArt className="mx-auto w-full max-w-md" /> : <CouchArt className="mx-auto w-full max-w-md" />}
        </div>
      </div>

      <div className="grid gap-4 p-4 sm:p-5">
        {setup.stations.length > 1 && (
          <Choice label="Which one">
            {setup.stations.map((s) => (
              <Chip key={s.id} active={s.id === station.id} onClick={() => setStationBySetup((prev) => ({ ...prev, [setup.key]: s.id }))}>
                {s.name}
              </Chip>
            ))}
          </Choice>
        )}

        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{station.name}</span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="size-4" aria-hidden />
            {station.capacity === 1 ? "1 player" : `Up to ${station.capacity} players`}
          </span>
          <span>{station.hourlyRate === null ? "Price at venue" : `${formatMoney(station.hourlyRate, currency)} / hour`}</span>
        </p>

        <Choice label="Day">
          {dates.map((d) => (
            <Chip key={d.date} active={d.date === date} disabled={d.closed} onClick={() => setDate(d.date)}>
              {d.label}
              {d.closed && <span className="sr-only"> (closed)</span>}
            </Chip>
          ))}
        </Choice>

        <Choice label="How long">
          {durations.map((d) => (
            <Chip key={d} active={d === duration} onClick={() => setDuration(d)}>
              {durationLabel(d)}
            </Chip>
          ))}
        </Choice>

        <div className="grid gap-2">
          <p className="pixel-label text-[0.62rem] text-muted-foreground" id="hero-times">
            Free start times
          </p>
          <div aria-labelledby="hero-times" aria-live="polite" className="min-h-[5.5rem]">
            {!current ? (
              <p className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden /> Checking the schedule…
              </p>
            ) : !current.data ? (
              <p className="py-3 text-sm text-destructive">Could not load times. Check your connection and try again.</p>
            ) : !current.data.open ? (
              <p className="py-3 text-sm text-muted-foreground">{current.data.reason}</p>
            ) : free.length === 0 ? (
              <p className="py-3 text-sm text-muted-foreground">Fully booked for this length on that day. Try another day or a shorter session.</p>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {free.slice(0, SLOT_LIMIT).map((slot) => (
                  <button
                    key={slot.startMinutes}
                    type="button"
                    onClick={() => router.push(bookHref(slot.startMinutes))}
                    className="h-10 rounded-xl border-2 border-drop bg-paper font-heading text-sm font-semibold shadow-[0_3px_0_0_var(--drop)] transition-all outline-none hover:-translate-y-0.5 hover:bg-mint focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-0.5 active:shadow-none"
                  >
                    {slot.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-dotted border-drop/15 pt-4">
          {game ? (
            <span className="inline-flex max-w-full items-center gap-2 rounded-xl border-2 border-drop/20 bg-volt-soft py-1 pr-1 pl-3 text-sm">
              <Gamepad2 className="size-4 shrink-0" aria-hidden />
              <span className="truncate">
                Playing <span className="font-semibold">{game.title}</span>
              </span>
              <button
                type="button"
                onClick={() => setGameId(null)}
                aria-label={`Remove ${game.title}`}
                className="grid size-7 shrink-0 place-items-center rounded-lg hover:bg-paper/70"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </span>
          ) : (
            <a href="#shelf" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              Pick a game from the shelf
            </a>
          )}
          <Link href={bookHref()} className="inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline">
            {free.length > SLOT_LIMIT ? `All ${free.length} times` : "More days and times"}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}

function Choice({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2">
      <p className="pixel-label text-[0.62rem] text-muted-foreground">{label}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

function Chip({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "h-9 rounded-xl border-2 px-3 text-sm transition-all outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:line-through disabled:opacity-40",
        active
          ? "border-drop bg-volt font-medium text-paper shadow-[0_3px_0_0_var(--drop)]"
          : "border-drop/20 bg-paper hover:border-drop/50",
      )}
    >
      {children}
    </button>
  );
}

export function HeroBookerSkeleton() {
  return (
    <div
      className="grid gap-4 rounded-[2rem] border-[3px] border-drop bg-paper p-4 shadow-[0_8px_0_0_var(--drop)]"
      aria-busy="true"
      aria-label="Loading booking"
    >
      <div className="h-16 animate-pulse rounded-2xl bg-surface-2" />
      <div className="h-56 animate-pulse rounded-2xl bg-surface-2" />
      <div className="h-9 w-2/3 animate-pulse rounded-xl bg-surface-2" />
      <div className="h-9 w-1/2 animate-pulse rounded-xl bg-surface-2" />
      <div className="h-24 animate-pulse rounded-xl bg-surface-2" />
    </div>
  );
}
