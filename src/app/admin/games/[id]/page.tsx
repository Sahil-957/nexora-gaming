import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { ActionButton } from "@/components/admin/action-form";
import { PageHeader, Section } from "@/components/admin/page-header";
import { Pill } from "@/components/shared/status";
import { GameCover } from "@/components/site/game-cover";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { deleteGame, removeGameCover } from "@/server/actions/admin/games";
import { CoverUploader } from "../cover-uploader";
import { GameForm } from "../game-form";

export const metadata: Metadata = { title: "Edit game" };
export const instant = false;

export default async function GamePage(props: PageProps<"/admin/games/[id]">) {
  await requirePermission("games.manage");
  const { id } = await props.params;
  const { created } = await props.searchParams;

  const [game, categories] = await Promise.all([
    db.game.findUnique({
      where: { id },
      include: {
        category: { select: { name: true } },
        stations: { select: { station: { select: { id: true, name: true } } } },
      },
    }),
    db.gameCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
  ]);
  if (!game) notFound();

  return (
    <>
      <PageHeader
        title={game.title}
        back={{ href: "/admin/games", label: "Games" }}
        actions={game.isAvailable ? <Pill tone="success">Available</Pill> : <Pill>Hidden</Pill>}
      />

      {created && (
        <p className="mb-6 rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm text-success" role="status">
          Game added. Upload a cover image to finish.
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Section title="Details">
          <GameForm
            categories={categories}
            game={{
              id: game.id,
              title: game.title,
              description: game.description,
              categoryId: game.categoryId,
              platform: game.platform,
              minPlayers: game.minPlayers,
              maxPlayers: game.maxPlayers,
              isFeatured: game.isFeatured,
              isAvailable: game.isAvailable,
              sortOrder: game.sortOrder,
            }}
          />
        </Section>

        <div className="grid content-start gap-6">
          <Section
            title="Cover image"
            description={
              game.coverImageUrl
                ? "This image is shown in the catalogue."
                : "Until you upload one, the catalogue shows generated title artwork."
            }
          >
            <div className="grid gap-4 sm:grid-cols-[9rem_1fr] xl:grid-cols-1">
              <GameCover
                title={game.title}
                genre={game.category?.name}
                coverImageUrl={game.coverImageUrl}
                className="aspect-[3/4] w-36 rounded-xl xl:w-44"
              />
              <div className="grid content-start gap-3">
                <CoverUploader gameId={game.id} hasCover={Boolean(game.coverImageUrl)} />
                {game.coverImageUrl && (
                  <div>
                    <ActionButton
                      action={removeGameCover}
                      fields={{ id: game.id }}
                      confirm="Remove the cover image?"
                      variant="ghost"
                    >
                      <Trash2 aria-hidden /> Remove cover
                    </ActionButton>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">
                  Only upload artwork you have the right to use, such as official press-kit covers.
                </p>
              </div>
            </div>
          </Section>

          <Section title="Stations" description="Assign games from each station’s page.">
            {game.stations.length === 0 ? (
              <p className="text-sm text-muted-foreground">Not assigned to any station yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {game.stations.map(({ station }) => (
                  <Link key={station.id} href={`/admin/stations/${station.id}`}>
                    <Pill tone="volt">{station.name}</Pill>
                  </Link>
                ))}
              </div>
            )}
          </Section>

          <Section title="Delete game">
            <div className="grid gap-3">
              <p className="text-sm text-muted-foreground">
                Removes the game from the catalogue and every station. Past bookings are kept. To hide it temporarily, untick
                “Available at the venue” instead.
              </p>
              <div>
                <ActionButton
                  action={deleteGame}
                  fields={{ id: game.id }}
                  confirm={`Delete “${game.title}” permanently?`}
                  variant="destructive"
                  size="default"
                >
                  <Trash2 aria-hidden /> Delete game
                </ActionButton>
              </div>
            </div>
          </Section>
        </div>
      </div>
    </>
  );
}
