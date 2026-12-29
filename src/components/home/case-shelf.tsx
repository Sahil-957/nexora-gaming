"use client";

import { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ConceptGame } from "@/components/concepts/data";

const CASE_RATIO = 0.79; // width / height of a game case

function players(g: ConceptGame) {
  return g.minPlayers === g.maxPlayers ? `${g.maxPlayers} player${g.maxPlayers === 1 ? "" : "s"}` : `${g.minPlayers}–${g.maxPlayers} players`;
}

/** Front of a case: plastic shell, white header strip, the game's own cover art. */
function CaseFront({ game }: { game: ConceptGame }) {
  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[5px] bg-[oklch(0.4_0.13_262)] p-[2.5%] shadow-[inset_0_0_0_1px_oklch(1_0_0/18%)]">
      <div className="flex h-[8.5%] shrink-0 items-center rounded-t-[3px] bg-[#fff] px-[6%]">
        <span className="text-[0.6em] leading-none font-black tracking-tight text-black">PS5</span>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-b-[3px] bg-[oklch(0.2_0.02_280)]">
        {game.coverImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={game.coverImageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-end bg-[linear-gradient(160deg,var(--volt),oklch(0.2_0.02_280))] p-[8%]">
            <span className="font-heading text-[1.5em] leading-none font-black text-[#fff] uppercase">{game.title}</span>
          </div>
        )}
      </div>
      {/* spine edge and gloss */}
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-[7%] bg-[linear-gradient(90deg,oklch(1_0_0/30%),oklch(1_0_0/4%)_60%,oklch(0_0_0/18%))]" />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,oklch(1_0_0/22%)_0%,transparent_32%,transparent_70%,oklch(1_0_0/8%)_100%)]" />
    </div>
  );
}

type Picked = { game: ConceptGame; from: { x: number; y: number; scale: number }; width: number };

/**
 * A shelf of game cases. Hovering tilts a case off the shelf; clicking picks
 * it up, carries it to the middle of the screen and turns it over to show the
 * back, where the game is described and can be added to the booking.
 */
export function CaseShelf({ games, chosenId, onChoose }: { games: ConceptGame[]; chosenId: string; onChoose: (id: string) => void }) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const [turned, setTurned] = useState(false);
  const origin = useRef<HTMLElement | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function pick(game: ConceptGame, el: HTMLElement) {
    const r = el.getBoundingClientRect();
    const width = Math.min(360, window.innerWidth - 40, (window.innerHeight - 40) * CASE_RATIO);
    origin.current = el;
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setTurned(false);
    setPicked({
      game,
      width,
      from: { x: r.left + r.width / 2 - window.innerWidth / 2, y: r.top + r.height / 2 - window.innerHeight / 2, scale: r.width / width },
    });
    // Two frames, so the case is first painted where it stood on the shelf.
    requestAnimationFrame(() => requestAnimationFrame(() => setTurned(true)));
  }

  function putBack() {
    setTurned(false);
    closeTimer.current = setTimeout(() => {
      setPicked(null);
      origin.current?.focus();
    }, 700);
  }

  useEffect(() => {
    if (!picked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") putBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picked]);

  return (
    <>
      <ul className="grid grid-cols-2 gap-y-10 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {games.map((g) => {
          const away = picked?.game.id === g.id;
          const chosen = g.id === chosenId;
          return (
            // Each cell carries its own piece of shelf, so the ledge runs unbroken along every row.
            <li key={g.id} className="relative px-3 pb-3 after:absolute after:inset-x-0 after:bottom-0 after:h-2 after:bg-[linear-gradient(180deg,oklch(1_0_0/55%),oklch(1_0_0/12%))] after:shadow-[0_18px_30px_-6px_oklch(0.72_0.17_295/45%)] sm:px-5">
              <button
                type="button"
                aria-label={`${g.title}: pick up the case`}
                onClick={(e) => pick(g, e.currentTarget.firstElementChild as HTMLElement)}
                className="group relative z-10 block w-full outline-none [perspective:900px]"
              >
                <div
                  style={{ aspectRatio: CASE_RATIO }}
                  className={cn(
                    "origin-bottom text-[clamp(0.9rem,1.6vw,1.15rem)] shadow-[0_10px_18px_-10px_oklch(0.17_0.006_280/60%)] transition-[transform,box-shadow,opacity] duration-300 ease-out [transform-style:preserve-3d]",
                    "group-hover:[transform:translateY(-14px)_rotateY(-16deg)_rotateZ(-1.5deg)] group-hover:shadow-[18px_26px_30px_-14px_oklch(0.17_0.006_280/55%)]",
                    "group-focus-visible:[transform:translateY(-14px)_rotateY(-16deg)_rotateZ(-1.5deg)] group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-volt",
                    chosen && "[transform:translateY(-8px)]",
                    away && "opacity-0",
                  )}
                >
                  <CaseFront game={g} />
                </div>
                {chosen && (
                  <span className="absolute -top-3 right-0 z-20 inline-flex items-center gap-1 rounded-full bg-volt px-2 py-1 text-[0.65rem] font-semibold text-[#fff]">
                    <Check className="size-3" aria-hidden /> Picked
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {picked && (
        <div className="fixed inset-0 z-[70] grid place-items-center [perspective:1600px]" role="dialog" aria-modal="true" aria-label={picked.game.title}>
          <div
            aria-hidden
            onClick={putBack}
            className={cn("absolute inset-0 bg-black/80 backdrop-blur-sm transition-opacity duration-500", turned ? "opacity-100" : "opacity-0")}
          />
          <div
            style={{
              width: picked.width,
              aspectRatio: CASE_RATIO,
              transform: turned
                ? "translate3d(0,0,0) scale(1) rotateY(180deg)"
                : `translate3d(${picked.from.x}px,${picked.from.y}px,0) scale(${picked.from.scale}) rotateY(0deg)`,
            }}
            className="relative text-[1.25rem] transition-transform duration-700 ease-[cubic-bezier(0.2,0.8,0.2,1)] [transform-style:preserve-3d]"
          >
            <div className="absolute inset-0 shadow-[0_40px_60px_-20px_oklch(0_0_0/60%)] [backface-visibility:hidden]">
              <CaseFront game={picked.game} />
            </div>
            {/* back of the case */}
            <div className="absolute inset-0 overflow-hidden rounded-[5px] bg-[oklch(0.4_0.13_262)] p-[2.5%] shadow-[0_40px_60px_-20px_oklch(0_0_0/60%)] [backface-visibility:hidden] [transform:rotateY(180deg)]">
              <div className="flex h-full flex-col rounded-[3px] bg-paper p-5 text-drop sm:p-6">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-mono text-[0.65rem] tracking-[0.2em] text-muted-foreground uppercase">
                    {[picked.game.genre, players(picked.game)].filter(Boolean).join(" · ")}
                  </p>
                  <button type="button" onClick={putBack} aria-label="Put the case back" className="-mt-1 -mr-1 grid size-8 shrink-0 place-items-center rounded-full hover:bg-surface-2">
                    <X className="size-4" aria-hidden />
                  </button>
                </div>
                <h3 className="mt-3 font-heading text-4xl leading-[0.9] font-black uppercase">{picked.game.title}</h3>
                <p className="mt-4 min-h-0 flex-1 overflow-y-auto text-sm leading-relaxed text-muted-foreground">
                  {picked.game.description ?? "Ask at the venue for details about this game."}
                </p>
                <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm">
                  <div>
                    <dt className="font-mono text-[0.6rem] tracking-[0.2em] text-muted-foreground uppercase">Players</dt>
                    <dd className="font-medium">{players(picked.game)}</dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[0.6rem] tracking-[0.2em] text-muted-foreground uppercase">Plays on</dt>
                    <dd className="font-medium">{picked.game.platform ?? "PS5"}</dd>
                  </div>
                </dl>
                <button
                  type="button"
                  onClick={() => {
                    onChoose(picked.game.id);
                    putBack();
                  }}
                  className="mt-5 inline-flex h-12 items-center justify-center rounded-md bg-drop px-5 text-sm font-semibold text-paper hover:bg-volt"
                >
                  {picked.game.id === chosenId ? "Picked — put it back" : "Play this game"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
