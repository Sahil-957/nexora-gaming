"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { CouchArt, RacingArt } from "@/components/site/setup-art";
import { durationLabel } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ConceptData } from "./data";
import { FreeTimes } from "./free-times";

const STEPS = ["setup", "day", "length", "game", "time"] as const;

/**
 * Concept "One Question": the page is a friendly conversation. One big
 * question per screen, giant answers, and it moves on by itself. The last
 * screen shows the free times that match the answers.
 */
export function WizardConcept({ venue, setups, dates, durations, games }: ConceptData) {
  const [index, setIndex] = useState(0);
  const [setupKey, setSetupKey] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [gameId, setGameId] = useState<string | null>(null);
  const step = STEPS[index];
  const setup = setups.find((s) => s.key === setupKey);
  const next = () => setIndex((i) => Math.min(i + 1, STEPS.length - 1));

  const answer =
    "w-full rounded-3xl border-[3px] border-drop bg-paper px-6 py-5 text-left font-heading text-2xl font-semibold shadow-[0_6px_0_0_var(--drop)] transition-all hover:-translate-y-1 hover:bg-sun active:translate-y-1 active:shadow-none disabled:opacity-40 disabled:line-through sm:text-3xl";

  return (
    <div className="flex min-h-svh flex-col bg-volt-soft text-drop">
      <header className="flex items-center gap-4 px-5 py-4 sm:px-8">
        <Link href="/concepts" className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/nexora-logo.jpg" alt="" className="size-9 rounded-full" />
          <span className="hidden font-heading font-semibold sm:block">{venue}</span>
        </Link>
        <div className="h-3 flex-1 overflow-hidden rounded-full border-2 border-drop bg-paper" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={index + 1} aria-label="Progress">
          <div className="h-full bg-volt transition-all duration-300" style={{ width: `${((index + 1) / STEPS.length) * 100}%` }} />
        </div>
        <span className="font-mono text-sm">
          {index + 1}/{STEPS.length}
        </span>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-5 py-8">
        {setups.length === 0 ? (
          <p className="text-center text-muted-foreground">Online booking is not open yet.</p>
        ) : (
          <div key={step} className="animate-in duration-300 fade-in slide-in-from-right-8">
            {index > 0 && (
              <button type="button" onClick={() => setIndex(index - 1)} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium">
                <ArrowLeft className="size-4" aria-hidden /> Back
              </button>
            )}

            {step === "setup" && (
              <>
                <Question>What are we playing on?</Question>
                <div className="grid gap-4 sm:grid-cols-2">
                  {setups.map((s) => (
                    <button key={s.key} type="button" onClick={() => { setSetupKey(s.key); next(); }} className={cn(answer, "text-center")}>
                      {s.kind === "racing" ? <RacingArt className="w-full" /> : <CouchArt className="w-full" />}
                      {s.label}
                      <span className="block font-sans text-sm font-normal text-muted-foreground">{s.blurb}</span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {step === "day" && (
              <>
                <Question>Which day?</Question>
                <div className="grid gap-3">
                  {dates.map((d) => (
                    <button key={d.date} type="button" disabled={d.closed} onClick={() => { setDate(d.date); next(); }} className={answer}>
                      {d.label}
                    </button>
                  ))}
                </div>
              </>
            )}

            {step === "length" && (
              <>
                <Question>How long do you want?</Question>
                <div className="grid gap-3 sm:grid-cols-2">
                  {durations.map((d) => (
                    <button key={d} type="button" onClick={() => { setDuration(d); next(); }} className={answer}>
                      {durationLabel(d)}
                    </button>
                  ))}
                </div>
              </>
            )}

            {step === "game" && (
              <>
                <Question>Got a game in mind?</Question>
                <div className="grid max-h-[55svh] gap-2 overflow-y-auto p-1 pb-3 sm:grid-cols-2">
                  <button type="button" onClick={() => { setGameId(null); next(); }} className={cn(answer, "py-3 text-lg sm:text-lg")}>
                    I will decide there
                  </button>
                  {games.map((g) => (
                    <button key={g.id} type="button" onClick={() => { setGameId(g.id); next(); }} className={cn(answer, "py-3 text-lg sm:text-lg")}>
                      {g.title}
                    </button>
                  ))}
                </div>
              </>
            )}

            {step === "time" && setup && date && duration && (
              <>
                <Question>Pick your start time.</Question>
                <div className="grid gap-4">
                  {setup.stations.map((station) => (
                    <div key={station.id} className="rounded-3xl border-[3px] border-drop bg-paper p-4">
                      <p className="mb-3 font-heading font-semibold">{station.name}</p>
                      <FreeTimes
                        station={station}
                        date={date}
                        duration={duration}
                        gameId={gameId}
                        limit={8}
                        className="grid grid-cols-3 gap-2 sm:grid-cols-4"
                        buttonClassName="h-11 rounded-xl border-2 border-drop text-sm font-semibold transition-colors hover:bg-mint"
                      />
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function Question({ children }: { children: React.ReactNode }) {
  return <h1 className="mb-6 font-heading text-4xl leading-tight font-bold text-balance sm:text-6xl">{children}</h1>;
}
