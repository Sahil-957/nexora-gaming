"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { toggleFavourite } from "@/server/actions/account";

type FavouritesResponse = { signedIn: boolean; gameIds: string[] };

// One request shared by every heart on the page.
let cached: Promise<FavouritesResponse> | null = null;

function loadFavourites() {
  cached ??= fetch("/api/favourites")
    .then((res) => (res.ok ? (res.json() as Promise<FavouritesResponse>) : { signedIn: false, gameIds: [] }))
    .catch(() => ({ signedIn: false, gameIds: [] }));
  return cached;
}

/**
 * Heart toggle for a game. Works on fully static pages: the saved state is
 * fetched in the browser, and signed-out visitors are sent to sign in.
 */
export function FavouriteButton({
  gameId,
  className,
  initial,
}: {
  gameId: string;
  className?: string;
  /** Pass when the server already knows the state (skips the fetch). */
  initial?: boolean;
}) {
  const router = useRouter();
  const [favourite, setFavourite] = useState(initial ?? false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (initial !== undefined) return;
    let active = true;
    loadFavourites().then((data) => {
      if (active) setFavourite(data.gameIds.includes(gameId));
    });
    return () => {
      active = false;
    };
  }, [gameId, initial]);

  function onClick(event: React.MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    startTransition(async () => {
      const result = await toggleFavourite(gameId);
      if (result.needsLogin) {
        toast.info("Sign in to save your favourite games.");
        router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      if (!result.ok || result.favourite === undefined) {
        toast.error("Could not update favourites. Please try again.");
        return;
      }
      cached = null;
      setFavourite(result.favourite);
      toast.success(result.favourite ? "Added to favourites" : "Removed from favourites");
    });
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      aria-pressed={favourite}
      aria-label={favourite ? "Remove from favourites" : "Add to favourites"}
      className={cn(
        "grid size-9 place-items-center rounded-full border border-white/15 bg-black/50 text-paper backdrop-blur transition hover:border-white/40 disabled:opacity-60",
        className,
      )}
    >
      <Heart className={cn("size-4 transition", favourite && "fill-volt text-volt")} aria-hidden />
    </button>
  );
}
