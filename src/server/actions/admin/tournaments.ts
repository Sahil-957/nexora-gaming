"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { fail, formValues, invalid, ok, type ActionState } from "@/lib/action-state";
import { inputToMinutes, isDateStr, zonedToUtc } from "@/lib/time";
import { audit } from "@/server/services/audit";
import { getSite, TAGS } from "@/server/services/site";
import { adminAction, checkbox, idField, optionalInt, optionalMoney, optionalText, requiredText } from "@/server/services/admin-helpers";

// Tournaments are part of the games offering, so they use the same permission.
const PERMISSION = "games.manage" as const;

const schema = z.object({
  id: z.string().trim().optional(),
  title: requiredText("Title", 100, 3),
  gameId: z.string().trim().max(60).optional(),
  date: z.string().trim().refine(isDateStr, "Choose the date."),
  time: z.string().trim().regex(/^\d{2}:\d{2}$/, "Choose the start time."),
  format: optionalText(80),
  entryFee: optionalMoney(1_000_000),
  prize: optionalText(160),
  maxEntries: optionalInt("Places", 2, 10_000),
  registerInfo: optionalText(300),
  description: optionalText(600),
  isPublished: checkbox,
});

/** Creates or updates a tournament. */
export async function saveTournament(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = schema.safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const { id, date, time, gameId, ...rest } = parsed.data;

    const minutes = inputToMinutes(time);
    if (minutes === null) return fail("Choose the start time.");
    const site = await getSite();
    if (gameId && !(await db.game.findUnique({ where: { id: gameId }, select: { id: true } }))) {
      return fail("That game no longer exists.");
    }
    const data = { ...rest, gameId: gameId || null, startsAt: zonedToUtc(date, minutes, site.location.timezone) };

    if (id) {
      const existing = await db.tournament.findUnique({ where: { id }, select: { id: true } });
      if (!existing) return fail("That tournament no longer exists.");
      await db.tournament.update({ where: { id }, data });
      await audit({ actorId: user.id, action: "tournament.update", entityType: "Tournament", entityId: id, metadata: { title: data.title } });
    } else {
      const created = await db.tournament.create({ data });
      await audit({ actorId: user.id, action: "tournament.create", entityType: "Tournament", entityId: created.id, metadata: { title: data.title } });
    }
    updateTag(TAGS.tournaments);
    refresh();
    return ok(id ? "Saved." : "Tournament added.");
  });
}

export async function toggleTournament(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z.object({ id: idField }).safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const item = await db.tournament.findUnique({ where: { id: parsed.data.id }, select: { id: true, isPublished: true } });
    if (!item) return fail("That tournament no longer exists.");
    await db.tournament.update({ where: { id: item.id }, data: { isPublished: !item.isPublished } });
    await audit({ actorId: user.id, action: "tournament.toggle", entityType: "Tournament", entityId: item.id, metadata: { isPublished: !item.isPublished } });
    updateTag(TAGS.tournaments);
    refresh();
    return ok(item.isPublished ? "Hidden from the home page." : "Now showing on the home page.");
  });
}

export async function deleteTournament(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z.object({ id: idField }).safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const item = await db.tournament.findUnique({ where: { id: parsed.data.id }, select: { id: true, title: true } });
    if (!item) return fail("That tournament no longer exists.");
    await db.tournament.delete({ where: { id: item.id } });
    await audit({ actorId: user.id, action: "tournament.delete", entityType: "Tournament", entityId: item.id, metadata: { title: item.title } });
    updateTag(TAGS.tournaments);
    refresh();
    return ok(`${item.title} deleted.`);
  });
}
