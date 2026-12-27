import type { Metadata } from "next";
import Link from "next/link";
import { Gamepad2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { ActionButton, ActionForm, FormField, Submit } from "@/components/admin/action-form";
import { Disclosure } from "@/components/admin/controls";
import { PageHeader, Section } from "@/components/admin/page-header";
import { EmptyState, Pill } from "@/components/shared/status";
import { GameCover } from "@/components/site/game-cover";
import { buttonVariants } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { deleteCategory, deleteGame, saveCategory } from "@/server/actions/admin/games";

export const metadata: Metadata = { title: "Games" };
export const instant = false;

export default async function GamesPage(props: PageProps<"/admin/games">) {
  await requirePermission("games.manage");
  const params = await props.searchParams;
  const q = (Array.isArray(params.q) ? params.q[0] : params.q)?.trim().slice(0, 80) ?? "";

  const [games, total, categories] = await Promise.all([
    db.game.findMany({
      where: q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { platform: { contains: q, mode: "insensitive" } },
              { category: { name: { contains: q, mode: "insensitive" } } },
            ],
          }
        : undefined,
      orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
      include: { category: { select: { name: true } }, _count: { select: { stations: true } } },
    }),
    db.game.count(),
    db.gameCategory.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { games: true } } },
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Games"
        description="The catalogue customers browse. Changes appear on the public site immediately."
        actions={
          <Link href="/admin/games/new" className={buttonVariants({ size: "lg" })}>
            <Plus aria-hidden /> Add game
          </Link>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-4">
          {total > 0 && (
            <form action="/admin/games" className="flex gap-2" role="search">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input
                  type="search"
                  name="q"
                  defaultValue={q}
                  placeholder="Search by title, platform or genre"
                  aria-label="Search games"
                  className="field-input pl-9"
                />
              </div>
              <button type="submit" className={buttonVariants({ variant: "secondary", size: "lg", className: "h-11 px-4" })}>
                Search
              </button>
              {q && (
                <Link href="/admin/games" className={buttonVariants({ variant: "ghost", size: "lg", className: "h-11 px-3" })}>
                  Clear
                </Link>
              )}
            </form>
          )}

          {total === 0 ? (
            <EmptyState
              icon={<Gamepad2 />}
              title="No games yet"
              description="Add the games you actually have at the venue. The public catalogue stays empty until you do."
              action={
                <Link href="/admin/games/new" className={buttonVariants({ size: "lg" })}>
                  <Plus aria-hidden /> Add game
                </Link>
              }
            />
          ) : games.length === 0 ? (
            <EmptyState icon={<Search />} title={`No games match “${q}”`} description="Try a different title, platform or genre." />
          ) : (
            <ul className="grid gap-3">
              {games.map((game) => (
                <li key={game.id} className="panel flex items-center gap-4 p-3 sm:p-4">
                  <Link href={`/admin/games/${game.id}`} className="w-14 shrink-0 sm:w-16" tabIndex={-1} aria-hidden>
                    <GameCover
                      title={game.title}
                      genre={game.category?.name}
                      coverImageUrl={game.coverImageUrl}
                      className="aspect-[3/4] w-full rounded-lg"
                    />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/games/${game.id}`} className="font-medium underline-offset-4 hover:underline">
                      {game.title}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">
                      {[
                        game.category?.name ?? "No genre",
                        game.platform,
                        game.minPlayers === game.maxPlayers ? `${game.minPlayers} player${game.minPlayers === 1 ? "" : "s"}` : `${game.minPlayers}–${game.maxPlayers} players`,
                        `${game._count.stations} station${game._count.stations === 1 ? "" : "s"}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {game.isAvailable ? <Pill tone="success">Available</Pill> : <Pill>Hidden</Pill>}
                      {game.isFeatured && <Pill tone="volt">Featured</Pill>}
                      {!game.coverImageUrl && <Pill tone="warning">No cover</Pill>}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
                    <Link
                      href={`/admin/games/${game.id}`}
                      className={buttonVariants({ variant: "outline", size: "icon" })}
                      title="Edit"
                    >
                      <Pencil aria-hidden />
                      <span className="sr-only">Edit {game.title}</span>
                    </Link>
                    <ActionButton
                      action={deleteGame}
                      fields={{ id: game.id, stay: "1" }}
                      confirm={`Delete “${game.title}” from the catalogue? This cannot be undone.`}
                      variant="ghost"
                      size="icon"
                      title="Delete"
                    >
                      <Trash2 aria-hidden />
                      <span className="sr-only">Delete {game.title}</span>
                    </ActionButton>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Section title="Genres" description="Used for the catalogue filters.">
          <div className="grid gap-2">
            {categories.length === 0 && <p className="text-sm text-muted-foreground">No genres yet.</p>}
            {categories.map((category) => (
              <Disclosure
                key={category.id}
                summary={
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-medium">{category.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {category._count.games} game{category._count.games === 1 ? "" : "s"}
                    </span>
                  </span>
                }
              >
                <div className="grid gap-3">
                  <ActionForm action={saveCategory} closeOnSuccess className="grid gap-3">
                    <input type="hidden" name="id" value={category.id} />
                    <FormField label="Rename" name="name" id={`genre-${category.id}`}>
                      <input id={`genre-${category.id}`} name="name" defaultValue={category.name} maxLength={40} className="field-input" />
                    </FormField>
                    <div>
                      <Submit variant="secondary" size="default">
                        Save name
                      </Submit>
                    </div>
                  </ActionForm>
                  <div>
                    <ActionButton
                      action={deleteCategory}
                      fields={{ id: category.id }}
                      confirm={
                        category._count.games > 0
                          ? `Delete “${category.name}”? Its ${category._count.games} game(s) stay in the catalogue with no genre.`
                          : `Delete “${category.name}”?`
                      }
                      variant="destructive"
                    >
                      <Trash2 aria-hidden /> Delete genre
                    </ActionButton>
                  </div>
                </div>
              </Disclosure>
            ))}

            <ActionForm action={saveCategory} resetOnSuccess className="mt-3 grid gap-3 border-t border-line pt-4">
              <FormField label="Add a genre" name="name" id="new-genre">
                <input id="new-genre" name="name" maxLength={40} placeholder="e.g. Co-op" className="field-input" />
              </FormField>
              <div>
                <Submit variant="secondary" size="default">
                  <Plus aria-hidden /> Add genre
                </Submit>
              </div>
            </ActionForm>
          </div>
        </Section>
      </div>
    </>
  );
}
