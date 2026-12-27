import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { GameForm } from "../game-form";

export const metadata: Metadata = { title: "Add game" };
export const instant = false;

export default async function NewGamePage() {
  await requirePermission("games.manage");
  const categories = await db.gameCategory.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });

  return (
    <>
      <PageHeader
        title="Add game"
        description="Save the game first; you can upload its cover image on the next screen."
        back={{ href: "/admin/games", label: "Games" }}
      />
      <Section className="max-w-3xl">
        <GameForm categories={categories} />
      </Section>
    </>
  );
}
