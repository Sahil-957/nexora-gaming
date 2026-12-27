"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, ArrowUp, Check, Loader2 } from "lucide-react";
import { GameCover } from "@/components/site/game-cover";
import { CouchArt, RacingArt } from "@/components/site/setup-art";
import { formatMoney } from "@/lib/format";
import { durationLabel } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ConceptData, ConceptSetup } from "./data";
import { bookHref, useAvailability } from "./use-availability";

/**
 * Concept "Split Screen": the whole first screen is the choice between the
 * two ways to play. The side you pick grows and turns into the booking form.
 */
export function SplitConcept({ venue, area, headline, setups, dates, durations, currency, games }: ConceptData) {
  const [activeKey, setActiveKey] = useState(setups[0]?.key ?? "couch");
  const [gameId, setGameId] = useState<string | null>(null);
  const game = games.find((g) => g.id === gameId) ?? null;

  return (
    <div className="bg-paper text-drop">
      <header className="flex items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <Link href="/concepts" className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/nexora-logo.jpg" alt="" className="size-10 rounded-full" />
          <span className="font-heading text-xl font-bold">{venue}</span>
        </Link>
        <nav className="flex items-center gap-5 text-sm font-medium">
          <a href="#games" className="hidden sm:block">
            Games
          </a>
          <Link href="/pricing" className="hidden sm:block">
            Pricing
          </Link>
          <Link href="/contact" className="hidden sm:block">
            Find us
          </Link>
          <Link href="/account" className="rounded-full bg-drop px-4 py-2 text-paper">
            My bookings
          </Link>
        </nav>
      </header>

      <div className="px-5 pb-6 sm:px-8">
        <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">
          PS5 gaming · Racing sim{area ? ` · ${area}` : ""}
        </p>
        <h1 className="mt-1 font-heading text-4xl leading-none font-bold sm:text-6xl">
          {headline} <span className="text-volt">Pick your side.</span>
        </h1>
      </div>

      {setups.length === 0 ? (
        <p className="px-8 py-24 text-center text-muted-foreground">Online booking is not open yet.</p>
      ) : (
        <section className="flex flex-col gap-3 px-3 pb-3 lg:h-[min(46rem,calc(100svh-13rem))] lg:min-h-[36rem] lg:flex-row" aria-label="Choose a setup and book">
          {setups.map((setup) => (
            <Side
              key={setup.key}
              setup={setup}
              active={setup.key === activeKey}
              onActivate={() => setActiveKey(setup.key)}
              dates={dates}
              durations={durations}
              currency={currency}
              gameId={gameId}
            />
          ))}
        </section>
      )}

      {games.length > 0 && (
        <section id="games" className="scroll-mt-4 py-14">
          <div className="flex items-end justify-between gap-4 px-5 sm:px-8">
            <div>
              <h2 className="font-heading text-3xl font-bold sm:text-5xl">What are you playing?</h2>
              <p className="mt-2 text-muted-foreground">Slide through the shelf and tap a game. It rides along with your booking.</p>
            </div>
            <Link href="/games" className="hidden shrink-0 items-center gap-1.5 text-sm font-medium sm:inline-flex">
              All games <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <ul className="mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-6 sm:px-8" aria-label="Games">
            {games.map((g, index) => {
              const picked = g.id === gameId;
              return (
                <li key={g.id} className="w-40 shrink-0 snap-start sm:w-52">
                  <button
                    type="button"
                    aria-pressed={picked}
                    onClick={() => setGameId(picked ? null : g.id)}
                    className="group block w-full text-left outline-none"
                  >
                    <span className="relative block">
                      <GameCover
                        title={g.title}
                        genre={g.genre}
                        coverImageUrl={g.coverImageUrl}
                        className={cn(
                          "rounded-2xl transition-transform duration-200 group-hover:-translate-y-1 group-focus-visible:ring-4 group-focus-visible:ring-volt",
                          picked && "ring-4 ring-volt ring-offset-4 ring-offset-paper",
                        )}
                      />
                      {picked && (
                        <span className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-volt text-paper">
                          <Check className="size-4" strokeWidth={3} aria-hidden />
                        </span>
                      )}
                    </span>
                    <span className="mt-3 flex items-baseline gap-2">
                      <span className="font-mono text-xs text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
                      <span className="font-heading leading-tight font-semibold">{g.title}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {game && (
        <div className="sticky bottom-0 z-40 border-t-2 border-drop bg-sun px-5 py-3 sm:px-8">
          <div className="flex items-center justify-between gap-4">
            <p className="truncate text-sm sm:text-base">
              Playing <span className="font-semibold">{game.title}</span>
            </p>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-drop px-4 py-2 text-sm font-semibold text-paper"
            >
              Choose a time <ArrowUp className="size-4" aria-hidden />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Side({
  setup,
  active,
  onActivate,
  dates,
  durations,
  currency,
  gameId,
}: {
  setup: ConceptSetup;
  active: boolean;
  onActivate: () => void;
  dates: ConceptData["dates"];
  durations: number[];
  currency: string;
  gameId: string | null;
}) {
  const racing = setup.kind === "racing";
  const Art = racing ? RacingArt : CouchArt;

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-[2rem] transition-[flex-grow] duration-500 ease-out lg:min-w-0 lg:basis-0",
        racing ? "bg-coral" : "bg-sun",
        active ? "lg:grow-[2.4]" : "lg:grow",
      )}
    >
      {racing && <div aria-hidden className="bg-chequer absolute inset-x-0 top-0 h-4" />}
      {active ? (
        <div className="grid h-full gap-6 p-6 sm:p-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] lg:items-center">
          <div className="animate-in duration-500 fade-in">
            <h2 className="font-heading text-4xl leading-none font-bold sm:text-6xl">{setup.label}</h2>
            <p className="mt-2 text-drop/80">{setup.blurb}</p>
            <Art className="mt-4 w-full max-w-md" />
          </div>
          <SideBooking setup={setup} dates={dates} durations={durations} currency={currency} gameId={gameId} />
        </div>
      ) : (
        <button
          type="button"
          onClick={onActivate}
          className="group flex h-full w-full flex-row items-center gap-5 p-6 text-left outline-none focus-visible:ring-4 focus-visible:ring-drop focus-visible:ring-inset lg:flex-col lg:justify-center lg:p-8 lg:text-center"
        >
          <Art className="w-28 shrink-0 transition-transform duration-300 group-hover:scale-105 lg:w-full lg:max-w-xs" />
          <span>
            <span className="block font-heading text-3xl leading-none font-bold lg:text-5xl">{setup.label}</span>
            <span className="mt-2 block text-drop/80">{setup.blurb}</span>
            <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-drop px-5 py-2.5 text-sm font-semibold text-paper">
              Book this <ArrowRight className="size-4" aria-hidden />
            </span>
          </span>
        </button>
      )}
    </div>
  );
}

function SideBooking({
  setup,
  dates,
  durations,
  currency,
  gameId,
}: {
  setup: ConceptSetup;
  dates: ConceptData["dates"];
  durations: number[];
  currency: string;
  gameId: string | null;
}) {
  const router = useRouter();
  const [stationId, setStationId] = useState(setup.stations[0].id);
  const station = setup.stations.find((s) => s.id === stationId) ?? setup.stations[0];
  const [date, setDate] = useState(() => dates.find((d) => !d.closed)?.date ?? dates[0].date);
  const [duration, setDuration] = useState(durations[0]);
  const { loading, failed, data } = useAvailability(station.id, date, duration);
  const free = data?.open ? data.slots.filter((s) => s.available) : [];

  return (
    <div className="grid animate-in gap-4 rounded-3xl bg-paper p-5 duration-500 fade-in slide-in-from-bottom-4 sm:p-6">
      {setup.stations.length > 1 && (
        <Row label="Station">
          {setup.stations.map((s) => (
            <Pill key={s.id} active={s.id === station.id} onClick={() => setStationId(s.id)}>
              {s.name}
            </Pill>
          ))}
        </Row>
      )}
      <Row label="Day">
        {dates.map((d) => (
          <Pill key={d.date} active={d.date === date} disabled={d.closed} onClick={() => setDate(d.date)}>
            {d.label}
          </Pill>
        ))}
      </Row>
      <Row label="Length">
        {durations.map((d) => (
          <Pill key={d} active={d === duration} onClick={() => setDuration(d)}>
            {durationLabel(d)}
          </Pill>
        ))}
      </Row>
      <div>
        <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Free start times</p>
        <div className="min-h-24" aria-live="polite">
          {loading ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Checking the schedule…
            </p>
          ) : failed ? (
            <p className="text-sm text-destructive">Could not load times. Try again.</p>
          ) : data && !data.open ? (
            <p className="text-sm text-muted-foreground">{data.reason}</p>
          ) : free.length === 0 ? (
            <p className="text-sm text-muted-foreground">Fully booked for this length. Try another day or a shorter session.</p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {free.slice(0, 12).map((slot) => (
                <button
                  key={slot.startMinutes}
                  type="button"
                  onClick={() => router.push(bookHref({ slug: station.slug, date, duration, start: slot.startMinutes, gameId }))}
                  className="h-10 rounded-full bg-surface-2 text-sm font-semibold transition-colors outline-none hover:bg-drop hover:text-paper focus-visible:ring-3 focus-visible:ring-volt"
                >
                  {slot.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <p className="flex flex-wrap items-center justify-between gap-2 border-t border-drop/10 pt-3 text-sm text-muted-foreground">
        <span>
          {station.capacity === 1 ? "1 player" : `Up to ${station.capacity} players`} ·{" "}
          {station.hourlyRate === null ? "price at the venue" : `${formatMoney(station.hourlyRate, currency)} an hour`}
        </span>
        <Link href={bookHref({ slug: station.slug, gameId })} className="font-medium text-drop underline-offset-4 hover:underline">
          More times
        </Link>
      </p>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

function Pill({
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
        "h-9 rounded-full px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-volt disabled:line-through disabled:opacity-40",
        active ? "bg-drop text-paper" : "bg-surface-2 hover:bg-volt-soft",
      )}
    >
      {children}
    </button>
  );
}
