import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { GamesCatalogue } from "@/components/site/games-catalogue";
import { PageHero } from "@/components/site/page-hero";
import { getGames } from "@/server/services/site";

export const metadata: Metadata = {
  title: "Games",
  description: "Browse the games you can play at Nexora Gaming. Search by title, genre or number of players.",
};

export default async function GamesPage() {
  const games = await getGames();

  return (
    <>
      <PageHero
        eyebrow="Catalogue"
        title="Games on the floor."
        description="Search the line-up, filter by genre or group size, and save the ones you want to play."
      />
      <section className="container-x py-12 sm:py-16">
        <GamesCatalogue games={games} />
      </section>
      {games.length > 0 && (
        <section className="container-x pb-20">
          <div className="panel flex flex-col items-start justify-between gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
            <div>
              <h2 className="text-xl font-semibold">Found your game?</h2>
              <p className="mt-1 text-sm text-muted-foreground">Reserve a station and it will be waiting for you.</p>
            </div>
            <Link href="/book" className="btn btn-primary">
              Book a session <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </section>
      )}
    </>
  );
}
