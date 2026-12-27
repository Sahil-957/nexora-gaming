"use client";

import { ArrowUp, Check, User, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { GameCover } from "./game-cover";
import { usePick } from "./pick-context";

export type ShelfGame = {
  id: string;
  title: string;
  genre: string | null;
  coverImageUrl: string | null;
  minPlayers: number;
  maxPlayers: number;
};

/**
 * The venue's games as cases standing on a shelf. Tapping a case pulls it
 * out and remembers it; the booking panel at the top then carries that game
 * into the booking.
 */
export function GameShelf({ games }: { games: ShelfGame[] }) {
  const { gameId, setGameId } = usePick();
  const picked = games.find((g) => g.id === gameId) ?? null;

  return (
    <div>
      <ul className="grid grid-cols-3 gap-x-4 gap-y-9 px-2 sm:grid-cols-4 lg:grid-cols-6" aria-label="Games on the shelf">
        {games.map((game) => {
          const active = game.id === gameId;
          return (
            <li
              key={game.id}
              className="relative pb-4 after:absolute after:-inset-x-2 after:bottom-0 after:h-4 after:border-y-2 after:border-drop after:bg-sun after:shadow-[0_5px_0_0_var(--drop)]"
            >
              <button
                type="button"
                aria-pressed={active}
                aria-label={`${game.title}${active ? " (picked)" : ""}`}
                onClick={() => setGameId(active ? null : game.id)}
                className={cn(
                  "group relative z-10 block w-full origin-bottom rounded-xl text-left transition-transform duration-200 outline-none hover:-translate-y-2 hover:-rotate-2 focus-visible:ring-3 focus-visible:ring-ring/60",
                  active && "-translate-y-4 -rotate-3",
                )}
              >
                <GameCover
                  title={game.title}
                  genre={game.genre}
                  coverImageUrl={game.coverImageUrl}
                  className={cn("rounded-xl border-[3px] border-drop", active && "ring-4 ring-volt")}
                />
                {active && (
                  <span className="absolute -top-2.5 -right-2.5 grid size-7 place-items-center rounded-full border-2 border-drop bg-mint text-drop">
                    <Check className="size-4" strokeWidth={3} aria-hidden />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <div
        aria-live="polite"
        className={cn(
          "mt-8 flex flex-col gap-3 rounded-2xl border-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between",
          picked ? "border-drop bg-volt-soft shadow-[0_4px_0_0_var(--drop)]" : "border-dashed border-drop/25",
        )}
      >
        {picked ? (
          <>
            <p className="min-w-0">
              <span className="font-heading text-lg font-semibold">{picked.title}</span>
              <span className="ml-2 inline-flex items-center gap-1 text-sm text-muted-foreground">
                {picked.genre ? `${picked.genre} · ` : ""}
                <User className="size-3.5" aria-hidden />
                {picked.minPlayers === picked.maxPlayers ? picked.maxPlayers : `${picked.minPlayers}–${picked.maxPlayers}`}
              </span>
              <span className="block text-sm text-muted-foreground">Picked. Now choose your time at the top of the page.</span>
            </p>
            <div className="flex shrink-0 gap-2">
              <a href="#book" className="btn btn-primary h-10 px-4 text-sm">
                <ArrowUp className="size-4" aria-hidden /> Choose a time
              </a>
              <button type="button" onClick={() => setGameId(null)} className="btn btn-ghost h-10 px-3 text-sm" aria-label="Put the game back">
                <X className="size-4" aria-hidden />
              </button>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Tap a game to pick it. You can still change your mind when you book.</p>
        )}
      </div>
    </div>
  );
}
