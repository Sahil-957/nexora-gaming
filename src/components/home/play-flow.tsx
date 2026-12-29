"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, Loader2, Minus, Plus } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { durationLabel } from "@/lib/time";
import { cn } from "@/lib/utils";
import { bookHref } from "./booking-link";
import { CaseShelf } from "./case-shelf";
import type { ConceptData } from "./data";
import { PadStage } from "./setup-scene";
import { useGroupAvailability } from "./use-group-availability";

type Mode = "solo" | "duo" | "racing" | "squad";
export type SetupPhotos = Partial<Record<Mode, string>>;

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

/** Spread a group over setups as evenly as possible, e.g. 6 players on 2 setups → 3 + 3. */
function splitGroup(players: number, setups: number) {
  const base = Math.floor(players / setups);
  return Array.from({ length: setups }, (_, i) => base + (i < players % setups ? 1 : 0));
}

const firstOpen = (dates: { date: string; closed: boolean }[]) => dates.find((d) => !d.closed)?.date ?? dates[0].date;

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

/**
 * The home page flow: say who is playing (the setup picture follows), pick a
 * game off the shelf, then a day and a really-free time. The page assigns the
 * station itself, and for a big group it finds a time when enough setups are
 * free together.
 */
export function PlayFlow({ headline, area, setups, dates, durations, currency, games, photos }: ConceptData & { photos: SetupPhotos }) {
  const router = useRouter();
  const couch = setups.find((s) => s.kind === "couch");
  const racing = setups.find((s) => s.kind === "racing");
  const seats = couch ? Math.min(...couch.stations.map((s) => s.capacity)) : 1;
  const couchMax = couch ? seats * couch.stations.length : 0;
  const racingMax = racing ? Math.min(2, Math.max(...racing.stations.map((s) => s.capacity))) : 1;

  const options: { key: Mode; title: string; sub: string; ok: boolean }[] = [
    { key: "solo", title: "Solo", sub: "One player, one setup", ok: !!couch },
    { key: "duo", title: "Doubles", sub: "Two players on the same setup", ok: !!couch && seats >= 2 },
    { key: "racing", title: "Racing sim", sub: racingMax > 1 ? "Solo, or two taking turns" : "One driver in the race seat", ok: !!racing },
    { key: "squad", title: "Squad", sub: couchMax > seats ? "3 or more — we add setups as you grow" : `3 to ${couchMax} players`, ok: !!couch && couchMax >= 3 },
  ];
  const [mode, setMode] = useState<Mode>(options.find((o) => o.ok)?.key ?? "solo");
  const [squad, setSquad] = useState(Math.min(5, Math.max(3, couchMax)));
  const [drivers, setDrivers] = useState(1);
  const [date, setDate] = useState(() => firstOpen(dates));
  const [duration, setDuration] = useState(durations[0]);
  const [gameId, setGameId] = useState("");

  const setup = mode === "racing" ? racing : couch;
  const players = mode === "solo" ? 1 : mode === "duo" ? 2 : mode === "racing" ? drivers : squad;
  const setupCount = mode === "racing" ? 1 : Math.max(1, Math.ceil(players / seats));
  const split = splitGroup(players, setupCount);
  const stations = setup?.stations ?? [];
  const availability = useGroupAvailability(stations.map((s) => s.id), date, duration);
  const offered = availability.slots.filter((s) => s.free.length >= setupCount);

  // The chosen time belongs to one group, day and length; changing any of them clears it.
  const pickKey = `${mode}|${players}|${date}|${duration}`;
  const [pick, setPick] = useState<{ key: string; start: number } | null>(null);
  const time = pick?.key === pickKey ? (offered.find((s) => s.startMinutes === pick.start) ?? null) : null;
  const assigned = time ? time.free.slice(0, setupCount).map((id, i) => ({ station: stations.find((s) => s.id === id)!, players: split[i] })) : [];
  const game = games.find((g) => g.id === gameId);
  const day = dates.find((d) => d.date === date);
  const rates = stations.map((s) => s.hourlyRate).filter((r): r is number => r !== null);
  const rate = rates.length ? `${formatMoney(Math.min(...rates), currency)} / hour${setupCount > 1 ? " per setup" : ""}` : "Rate at the venue";
  const href = (a: (typeof assigned)[number]) =>
    bookHref({ slug: a.station.slug, date, duration, start: time!.startMinutes, gameId: gameId || null, players: a.players });

  if (!setup) {
    return (
      <section className="mx-auto w-full max-w-6xl px-5 py-24 text-center sm:px-8">
        <h1 className="font-heading text-6xl font-black uppercase">{headline}</h1>
        <p className="mt-4 text-muted-foreground">Online booking opens soon. Walk in or contact the venue to reserve a session.</p>
      </section>
    );
  }

  return (
    <>
      {/* 1 · who is playing: a game-style main menu over a real photo that follows the choice */}
      <section className="relative isolate overflow-hidden border-b border-line">
        {(["couch", "racing"] as const).map((kind) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={kind}
            src={(kind === setup.kind && photos[mode]) || `/media/${kind}.jpg`}
            alt=""
            className={cn("absolute inset-0 -z-20 h-full w-full object-cover transition-[opacity,transform] duration-700", kind === setup.kind ? "scale-100 opacity-100" : "scale-105 opacity-0", kind === "racing" && "object-[50%_82%] brightness-125")}
          />
        ))}
        <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,var(--ink)_0%,color-mix(in_oklch,var(--ink)_88%,transparent)_38%,color-mix(in_oklch,var(--ink)_35%,transparent)_100%)]" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-[linear-gradient(0deg,var(--ink),transparent)]" />

        <div className="mx-auto grid w-full max-w-7xl gap-10 px-5 pt-10 pb-8 sm:px-8 sm:pt-14 lg:min-h-[44rem] lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-12">
          <div className="flex flex-col">
            <p className={label}>
              <span className="text-volt">●</span> PS5 lounge · Racing simulator{area ? ` · ${area}` : ""}
            </p>
            <h1 className="mt-3 font-heading text-[clamp(2.4rem,5vw,3.8rem)] leading-[0.95] font-black text-balance">{headline}</h1>

            <p className="mt-8 mb-3 font-mono text-[0.68rem] tracking-[0.22em] text-volt uppercase">Select mode</p>
            <div role="radiogroup" aria-label="Who is playing" className="grid gap-1.5">
              {options.map((o, i) => {
                const active = o.key === mode;
                return (
                  <button
                    key={o.key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={!o.ok}
                    onClick={() => setMode(o.key)}
                    className={cn("group relative isolate flex items-center gap-4 py-3 pr-5 pl-6 text-left transition-[padding] duration-200 disabled:cursor-not-allowed disabled:opacity-35", focus, active && "pl-9")}
                  >
                    {/* the slanted plate behind each menu row */}
                    <span aria-hidden className={cn("absolute inset-0 -z-10 -skew-x-12 border-l-4 transition-colors duration-200", active ? "border-volt bg-drop" : "border-transparent bg-black/45 backdrop-blur group-hover:border-drop/60 group-hover:bg-black/65")} />
                    <span className={cn("font-mono text-xs tabular-nums", active ? "text-paper/60" : "text-muted-foreground")}>0{i + 1}</span>
                    <span className="grid">
                      <span className={cn("font-heading text-2xl leading-tight font-black tracking-wide uppercase", active ? "text-paper" : "text-drop")}>{o.title}</span>
                      <span className={cn("text-xs", active ? "text-paper/70" : "text-muted-foreground")}>{o.sub}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {mode === "squad" && (
              <div className="mt-3 flex items-center justify-between gap-4 border border-line bg-black/50 p-3 pl-4 backdrop-blur">
                <p className="text-sm">
                  <span className="font-semibold">How many of you?</span> <span className="text-muted-foreground">Up to {seats} share one setup.</span>
                </p>
                <div className="flex items-center gap-1">
                  <button type="button" aria-label="Fewer players" disabled={squad <= 3} onClick={() => setSquad(squad - 1)} className={cn("grid size-9 place-items-center border border-line hover:border-drop disabled:opacity-35", focus)}>
                    <Minus className="size-4" aria-hidden />
                  </button>
                  <span aria-live="polite" className="w-10 text-center font-heading text-3xl leading-none font-black tabular-nums">{squad}</span>
                  <button type="button" aria-label="More players" disabled={squad >= couchMax} onClick={() => setSquad(squad + 1)} className={cn("grid size-9 place-items-center border border-line hover:border-drop disabled:opacity-35", focus)}>
                    <Plus className="size-4" aria-hidden />
                  </button>
                </div>
              </div>
            )}
            {mode === "racing" && racingMax > 1 && (
              <div className="mt-3 flex gap-2" role="group" aria-label="Drivers">
                <button type="button" aria-pressed={drivers === 1} onClick={() => setDrivers(1)} className={chip(drivers === 1)}>Solo driver</button>
                <button type="button" aria-pressed={drivers === 2} onClick={() => setDrivers(2)} className={chip(drivers === 2)}>Duo, taking turns</button>
              </div>
            )}
          </div>

          {/* the stage: real controllers, one per player */}
          <div className="flex min-h-[14rem] flex-col justify-end gap-8">
            {setup.kind === "couch" ? (
              <PadStage split={split} className="flex-1 content-center" />
            ) : (
              <div className="flex flex-1 items-end justify-end gap-2">
                {Array.from({ length: players }, (_, i) => (
                  <span key={i} className="border-l-2 border-volt bg-black/55 px-3 py-1.5 font-mono text-[0.68rem] tracking-[0.22em] uppercase backdrop-blur">Driver {i + 1}</span>
                ))}
              </div>
            )}
            {/* HUD strip */}
            <div className="flex flex-wrap items-end justify-between gap-6 border-t border-line bg-black/45 p-5 backdrop-blur">
              <dl className="flex gap-8 sm:gap-12">
                <Fact term="Players" value={String(players)} />
                <Fact term={setupCount === 1 ? "Setup" : "Setups"} value={String(setupCount)} />
                <Fact term="From" value={rate} small />
              </dl>
              <div className="flex flex-wrap items-center gap-5">
                <button type="button" onClick={() => scrollTo("when")} className={cn("text-xs font-semibold tracking-[0.18em] text-muted-foreground uppercase hover:text-drop", focus)}>
                  Skip to times
                </button>
                <button type="button" onClick={() => scrollTo("shelf")} className={cn("group relative isolate inline-flex h-12 items-center gap-2 px-7 text-sm font-bold tracking-[0.14em] text-paper uppercase", focus)}>
                  <span aria-hidden className="absolute inset-0 -z-10 -skew-x-12 bg-drop transition-colors group-hover:bg-volt" />
                  Choose your game <ArrowDown className="size-4" aria-hidden />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2 · the shelf */}
      {games.length > 0 && (
        <section id="shelf" className="mx-auto w-full max-w-6xl scroll-mt-20 px-5 pt-24 sm:px-8 sm:pt-32">
          <SectionHead n="02" title="Pick your game" note="Pick up a case to read the back. Optional — you can also decide at the venue." />
          <div className="mt-12">
            <CaseShelf
              games={games}
              chosenId={gameId}
              onChoose={(id) => {
                setGameId(id === gameId ? "" : id);
                if (id !== gameId) setTimeout(() => scrollTo("when"), 750);
              }}
            />
          </div>
        </section>
      )}

      {/* 3 · when */}
      <section id="when" className="mx-auto w-full max-w-6xl scroll-mt-20 px-5 pt-24 pb-24 sm:px-8 sm:pt-32 sm:pb-32">
        <SectionHead n="03" title="Choose your time" note="Only times that are really free are shown." />
        <div className="mt-10 flex flex-col overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_40px_80px_-40px_oklch(0.17_0.006_280/35%)] lg:flex-row">
          <div className="min-w-0 flex-1 p-6 sm:p-10">
            <p className="mb-3 text-sm font-semibold">Day</p>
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
                    <span className="font-heading text-3xl leading-none font-bold tabular-nums">{p.day}</span>
                    <span className="font-mono text-[0.65rem] tracking-[0.18em] uppercase opacity-70">{d.closed ? "Closed" : p.month}</span>
                  </button>
                );
              })}
            </div>

            <p className="mt-8 mb-3 border-t border-line pt-5 text-sm font-semibold">Session length</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Session length">
              {durations.map((d) => (
                <button key={d} type="button" aria-pressed={d === duration} onClick={() => setDuration(d)} className={chip(d === duration)}>
                  {durationLabel(d)}
                </button>
              ))}
            </div>

            <p className="mt-8 mb-3 border-t border-line pt-5 text-sm font-semibold">
              Start time{setupCount > 1 && <span className="ml-2 font-normal text-muted-foreground">when {setupCount} setups are free together</span>}
            </p>
            {availability.loading ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden /> Checking the schedule…
              </p>
            ) : availability.failed ? (
              <p className="text-sm text-muted-foreground">Could not load times. Try again.</p>
            ) : availability.closedReason ? (
              <p className="text-sm text-muted-foreground">{availability.closedReason}</p>
            ) : offered.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {setupCount > 1 ? `No time has ${setupCount} setups free together for this length.` : "Fully booked for this length."} Try another day or a shorter session.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6" role="group" aria-label="Start time">
                {offered.map((s) => (
                  <button key={s.startMinutes} type="button" aria-pressed={time?.startMinutes === s.startMinutes} onClick={() => setPick({ key: pickKey, start: s.startMinutes })} className={chip(time?.startMinutes === s.startMinutes)}>
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* the pass */}
          <div className="relative flex flex-col gap-7 bg-drop p-6 text-paper sm:p-10 lg:w-[23rem]">
            <div aria-hidden className="absolute inset-x-0 top-0 border-t border-dashed border-paper/30 lg:inset-x-auto lg:inset-y-0 lg:left-0 lg:border-t-0 lg:border-l" />
            <p className="font-mono text-[0.65rem] tracking-[0.22em] text-paper/50 uppercase">Your session pass</p>
            <div>
              <p className="font-mono text-[0.65rem] tracking-[0.22em] text-paper/50 uppercase">Start</p>
              <p key={time?.label ?? "none"} className={cn("font-heading text-7xl leading-none font-black tabular-nums animate-in fade-in slide-in-from-bottom-1", time ? "tk-hi" : "text-paper/25")}>
                {time ? time.label : "--:--"}
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-5">
              <PassField term="Playing" value={options.find((o) => o.key === mode)!.title} />
              <PassField term="Players" value={String(players)} />
              <PassField term="Date" value={day?.label ?? ""} />
              <PassField term="Length" value={durationLabel(duration)} />
              <PassField term="Game" value={game?.title ?? "Decide at the venue"} />
              <PassField term="Rate" value={rate} />
            </dl>

            <div className="mt-auto grid gap-3">
              <div aria-hidden className="tk-barcode h-9 text-paper/70" />
              {assigned.length > 1 ? (
                <>
                  <p className="text-sm text-paper/70">Your group needs {assigned.length} setups. Book each one; they open in a new tab and are held only once confirmed.</p>
                  {assigned.map((a, i) => (
                    <a key={a.station.id} href={href(a)} target="_blank" rel="noopener" className="inline-flex h-12 items-center justify-between gap-2 rounded-md bg-paper px-4 text-sm font-semibold text-drop hover:bg-(--tk-hi)">
                      <span>
                        Setup {i + 1} · {a.station.name} · {a.players} players
                      </span>
                      <ArrowUpRight className="size-4 shrink-0" aria-hidden />
                    </a>
                  ))}
                </>
              ) : (
                <>
                  {assigned[0] && <p className="text-sm text-paper/70">You will be on {assigned[0].station.name}.</p>}
                  <button
                    type="button"
                    disabled={!assigned[0]}
                    onClick={() => assigned[0] && router.push(href(assigned[0]))}
                    className="inline-flex h-13 items-center justify-center gap-2 rounded-md bg-paper px-5 text-sm font-semibold text-drop transition-colors outline-none hover:bg-(--tk-hi) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper disabled:bg-paper/10 disabled:text-paper/40"
                  >
                    {time ? "Continue to confirm" : "Choose a start time"} <ArrowRight className="size-4" aria-hidden />
                  </button>
                </>
              )}
              <p className="text-xs leading-relaxed text-paper/50">The final price is shown before you confirm.</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function SectionHead({ n, title, note }: { n: string; title: string; note: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] sm:items-end">
      <div>
        <p className="font-mono text-xs text-volt">{n}</p>
        <h2 className="mt-2 font-heading text-5xl leading-[0.9] font-black uppercase sm:text-7xl">{title}</h2>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">{note}</p>
    </div>
  );
}

function Fact({ term, value, small }: { term: string; value: string; small?: boolean }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className={cn(label, "mt-1")}>{term}</dt>
      <dd key={value} className={cn("font-heading leading-none font-black tabular-nums animate-in fade-in", small ? "text-lg sm:text-xl" : "text-4xl")}>{value}</dd>
    </div>
  );
}

function PassField({ term, value }: { term: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="font-mono text-[0.65rem] tracking-[0.22em] text-paper/50 uppercase">{term}</dt>
      <dd className="mt-1 truncate text-sm font-medium">{value}</dd>
    </div>
  );
}
