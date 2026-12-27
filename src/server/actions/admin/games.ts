"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { fail, formValues, invalid, ok, type ActionState } from "@/lib/action-state";
import { audit } from "@/server/services/audit";
import { TAGS } from "@/server/services/site";
import { removeImage } from "@/server/services/admin-uploads";
import {
  adminAction,
  checkbox,
  idField,
  optionalText,
  requiredInt,
  requiredText,
  sortOrderField,
  uniqueSlug,
} from "@/server/services/admin-helpers";

const PERMISSION = "games.manage" as const;

const gameSchema = z
  .object({
    id: z.string().trim().optional(),
    title: requiredText("Title", 100, 2),
    description: optionalText(1000),
    categoryId: optionalText(60),
    platform: optionalText(80),
    minPlayers: requiredInt("Minimum players", 1, 64),
    maxPlayers: requiredInt("Maximum players", 1, 64),
    isFeatured: checkbox,
    isAvailable: checkbox,
    sortOrder: sortOrderField,
  })
  .refine((v) => v.maxPlayers >= v.minPlayers, {
    path: ["maxPlayers"],
    message: "Cannot be less than the minimum.",
  });

/** Creates a game (no id) or updates it. The cover image is uploaded separately. */
export async function saveGame(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = gameSchema.safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const { id, ...data } = parsed.data;

    if (data.categoryId) {
      const category = await db.gameCategory.findUnique({ where: { id: data.categoryId }, select: { id: true } });
      if (!category) return fail("That genre no longer exists.", { categoryId: ["Choose a genre from the list."] });
    }

    if (!id) {
      const game = await db.game.create({ data: { ...data, slug: await uniqueSlug("game", data.title) } });
      await audit({ actorId: user.id, action: "game.create", entityType: "Game", entityId: game.id, metadata: { title: game.title } });
      updateTag(TAGS.games);
      redirect(`/admin/games/${game.id}?created=1`);
    }

    const existing = await db.game.findUnique({ where: { id }, select: { title: true } });
    if (!existing) return fail("Game not found.");

    await db.game.update({
      where: { id },
      data: {
        ...data,
        ...(existing.title !== data.title ? { slug: await uniqueSlug("game", data.title, id) } : {}),
      },
    });
    await audit({ actorId: user.id, action: "game.update", entityType: "Game", entityId: id });
    updateTag(TAGS.games);
    refresh();
    return ok("Game saved.");
  });
}

export async function deleteGame(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z.object({ id: idField, stay: z.string().optional() }).safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const { id, stay } = parsed.data;

    const game = await db.game.findUnique({ where: { id }, select: { title: true, coverImageUrl: true } });
    if (!game) return fail("Game not found.");

    // Bookings keep their history: Booking.gameId is set to NULL by the database.
    await db.game.delete({ where: { id } });
    await removeImage(game.coverImageUrl);
    await audit({ actorId: user.id, action: "game.delete", entityType: "Game", entityId: id, metadata: { title: game.title } });
    updateTag(TAGS.games);
    updateTag(TAGS.stations);
    if (stay) {
      refresh();
      return ok(`${game.title} deleted.`);
    }
    redirect("/admin/games");
  });
}

export async function removeGameCover(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z.object({ id: idField }).safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);

    const game = await db.game.findUnique({ where: { id: parsed.data.id }, select: { id: true, coverImageUrl: true } });
    if (!game) return fail("Game not found.");
    if (!game.coverImageUrl) return ok();

    await db.game.update({ where: { id: game.id }, data: { coverImageUrl: null } });
    await removeImage(game.coverImageUrl);
    await audit({ actorId: user.id, action: "game.cover_remove", entityType: "Game", entityId: game.id });
    updateTag(TAGS.games);
    refresh();
    return ok("Cover removed.");
  });
}

const categorySchema = z.object({
  id: z.string().trim().optional(),
  name: requiredText("Genre name", 40, 2),
});

/** Adds a genre (no id) or renames one. */
export async function saveCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = categorySchema.safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const { id, name } = parsed.data;

    const duplicate = await db.gameCategory.findFirst({
      where: { name: { equals: name, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) },
      select: { id: true },
    });
    if (duplicate) return fail("A genre with that name already exists.", { name: ["That genre already exists."] });

    if (id) {
      const existing = await db.gameCategory.findUnique({ where: { id }, select: { id: true } });
      if (!existing) return fail("That genre no longer exists.");
      await db.gameCategory.update({ where: { id }, data: { name, slug: await uniqueSlug("gameCategory", name, id) } });
      await audit({ actorId: user.id, action: "genre.rename", entityType: "GameCategory", entityId: id, metadata: { name } });
    } else {
      const last = await db.gameCategory.aggregate({ _max: { sortOrder: true } });
      const created = await db.gameCategory.create({
        data: { name, slug: await uniqueSlug("gameCategory", name), sortOrder: (last._max.sortOrder ?? -1) + 1 },
      });
      await audit({ actorId: user.id, action: "genre.create", entityType: "GameCategory", entityId: created.id, metadata: { name } });
    }
    updateTag(TAGS.games);
    refresh();
    return ok(id ? "Genre renamed." : "Genre added.");
  });
}

export async function deleteCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z.object({ id: idField }).safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);

    const category = await db.gameCategory.findUnique({ where: { id: parsed.data.id }, select: { id: true, name: true } });
    if (!category) return fail("That genre no longer exists.");

    // Games in this genre stay in the catalogue with no genre (ON DELETE SET NULL).
    await db.gameCategory.delete({ where: { id: category.id } });
    await audit({ actorId: user.id, action: "genre.delete", entityType: "GameCategory", entityId: category.id, metadata: { name: category.name } });
    updateTag(TAGS.games);
    refresh();
    return ok(`${category.name} deleted.`);
  });
}
