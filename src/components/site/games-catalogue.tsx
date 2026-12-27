"use client";

import { useMemo, useState } from "react";
import { Gamepad2, Search, SearchX, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/shared/status";
import { FavouriteButton } from "@/components/account/favourite-button";
import type { GameDto } from "@/server/services/site";
import { GameCover } from "./game-cover";

const PLAYER_FILTERS = [
  { value: "any", label: "Any players" },
  { value: "solo", label: "Solo" },
  { value: "two", label: "2 players" },
  { value: "group", label: "3+ players" },
] as const;

type PlayerFilter = (typeof PLAYER_FILTERS)[number]["value"];

function matchesPlayers(game: GameDto, filter: PlayerFilter) {
  switch (filter) {
    case "solo":
      return game.minPlayers <= 1;
    case "two":
      return game.minPlayers <= 2 && game.maxPlayers >= 2;
    case "group":
      return game.maxPlayers >= 3;
    default:
      return true;
  }
}

function playersText(game: GameDto) {
  if (game.minPlayers === game.maxPlayers) return game.maxPlayers === 1 ? "1 player" : `${game.maxPlayers} players`;
  return `${game.minPlayers}–${game.maxPlayers} players`;
}

/** Search and filters run in the browser over the list the server rendered. */
export function GamesCatalogue({ games }: { games: GameDto[] }) {
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("all");
  const [players, setPlayers] = useState<PlayerFilter>("any");

  const genres = useMemo(() => {
    const seen = new Map<string, string>();
    for (const game of games) if (game.genreSlug && game.genre) seen.set(game.genreSlug, game.genre);
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [games]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return games.filter((game) => {
      if (genre !== "all" && game.genreSlug !== genre) return false;
      if (!matchesPlayers(game, players)) return false;
      if (!q) return true;
      return [game.title, game.genre, game.platform, game.description]
        .filter(Boolean)
        .some((text) => text!.toLowerCase().includes(q));
    });
  }, [games, query, genre, players]);

  if (games.length === 0) {
    return (
      <EmptyState
        icon={<Gamepad2 />}
        title="The catalogue is being put together"
        description="Games will appear here as soon as they are added. Check back shortly."
      />
    );
  }

  const filtersActive = query !== "" || genre !== "all" || players !== "any";
  const reset = () => {
    setQuery("");
    setGenre("all");
    setPlayers("any");
  };

  return (
    <div className="grid gap-8">
      <div className="panel grid gap-4 p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <div className="relative">
            <label htmlFor="game-search" className="sr-only">
              Search games
            </label>
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              id="game-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by title, genre or platform"
              className="field-input pl-10"
              autoComplete="off"
            />
          </div>
          <div>
            <label htmlFor="game-players" className="sr-only">
              Number of players
            </label>
            <select
              id="game-players"
              value={players}
              onChange={(event) => setPlayers(event.target.value as PlayerFilter)}
              className="field-input sm:w-44"
            >
              {PLAYER_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {genres.length > 0 && (
          <div role="group" aria-label="Filter by genre" className="flex flex-wrap gap-2">
            {[["all", "All genres"] as const, ...genres].map(([slug, name]) => (
              <button
                key={slug}
                type="button"
                onClick={() => setGenre(slug)}
                aria-pressed={genre === slug}
                className={cn(
                  "h-9 rounded-full border px-4 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  genre === slug
                    ? "border-volt bg-volt/15 text-foreground"
                    : "border-line text-muted-foreground hover:border-white/20 hover:text-foreground",
                )}
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-4 text-sm text-muted-foreground">
        <p role="status" aria-live="polite">
          {filtered.length === games.length
            ? `${games.length} ${games.length === 1 ? "game" : "games"}`
            : `${filtered.length} of ${games.length} games`}
        </p>
        {filtersActive && (
          <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 hover:text-foreground">
            <X className="size-3.5" aria-hidden /> Clear filters
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<SearchX />}
          title="No games match those filters"
          description="Try a different search, genre or player count."
          action={
            <button type="button" onClick={reset} className="btn btn-ghost">
              Clear filters
            </button>
          }
        />
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4">
          {filtered.map((game) => (
            <li key={game.id}>
              <article className="group grid gap-3">
                <div className="relative">
                  <GameCover
                    title={game.title}
                    genre={game.genre}
                    coverImageUrl={game.coverImageUrl}
                    className="transition-transform duration-500 ease-out group-hover:-translate-y-1.5"
                  />
                  <FavouriteButton gameId={game.id} className="absolute top-2.5 right-2.5 z-10" />
                </div>
                <div className="grid gap-1.5">
                  <h2 className="text-base leading-snug font-semibold">{game.title}</h2>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    {game.genre && <span className="text-volt">{game.genre}</span>}
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3" aria-hidden />
                      {playersText(game)}
                    </span>
                  </p>
                  {game.platform && <p className="text-xs text-muted-foreground">{game.platform}</p>}
                  {game.description && (
                    <p className="line-clamp-3 text-sm text-muted-foreground">{game.description}</p>
                  )}
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
