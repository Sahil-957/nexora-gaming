"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { fail, formValues, invalid, ok, type ActionState } from "@/lib/action-state";
import { audit } from "@/server/services/audit";
import { TAGS } from "@/server/services/site";
import {
  adminAction,
  checkbox,
  idField,
  optionalMoney,
  optionalText,
  requiredInt,
  requiredText,
  sortOrderField,
  uniqueSlug,
} from "@/server/services/admin-helpers";

const PERMISSION = "stations.manage" as const;

const stationSchema = z
  .object({
    id: z.string().trim().optional(),
    name: requiredText("Name", 60, 2),
    type: z.enum(["CONSOLE", "PC", "VR", "SIMULATOR", "OTHER"], { error: "Choose a station type." }),
    description: optionalText(500),
    capacity: requiredInt("Capacity", 1, 20),
    includedPlayers: requiredInt("Included players", 1, 20),
    hourlyRate: optionalMoney(100_000),
    extraPlayerRate: optionalMoney(100_000),
    isBookableOnline: checkbox,
    sortOrder: sortOrderField,
  })
  .refine((v) => v.includedPlayers <= v.capacity, {
    path: ["includedPlayers"],
    message: "Cannot be more than the capacity.",
  });

/** Creates a station (no id) or updates its details. */
export async function saveStation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = stationSchema.safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const { id, ...data } = parsed.data;

    if (!id) {
      const location = await db.location.findFirst({ where: { isPrimary: true }, select: { id: true } });
      if (!location) return fail("The venue location has not been set up. Run the database seed first.");
      const station = await db.gamingStation.create({
        data: { ...data, locationId: location.id, slug: await uniqueSlug("gamingStation", data.name) },
      });
      await audit({ actorId: user.id, action: "station.create", entityType: "GamingStation", entityId: station.id, metadata: { name: station.name } });
      updateTag(TAGS.stations);
      redirect(`/admin/stations/${station.id}?created=1`);
    }

    const existing = await db.gamingStation.findUnique({ where: { id }, select: { id: true, name: true } });
    if (!existing) return fail("Station not found.");

    await db.gamingStation.update({
      where: { id },
      data: {
        ...data,
        // Keep links stable: only re-slug when the name actually changes.
        ...(existing.name !== data.name ? { slug: await uniqueSlug("gamingStation", data.name, id) } : {}),
      },
    });
    await audit({
      actorId: user.id,
      action: "station.update",
      entityType: "GamingStation",
      entityId: id,
      metadata: { hourlyRate: data.hourlyRate, extraPlayerRate: data.extraPlayerRate },
    });
    updateTag(TAGS.stations);
    refresh();
    return ok("Station saved.");
  });
}

const statusSchema = z.object({
  id: idField,
  status: z.enum(["AVAILABLE", "MAINTENANCE", "DISABLED"]),
});

export async function setStationStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = statusSchema.safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const { id, status } = parsed.data;

    const station = await db.gamingStation.findUnique({ where: { id }, select: { status: true } });
    if (!station) return fail("Station not found.");
    if (station.status === status) return ok();

    await db.gamingStation.update({ where: { id }, data: { status } });
    await audit({ actorId: user.id, action: "station.status", entityType: "GamingStation", entityId: id, metadata: { from: station.status, to: status } });
    updateTag(TAGS.stations);
    refresh();

    if (status !== "AVAILABLE") {
      const upcoming = await db.booking.count({
        where: { stationId: id, status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] }, endAt: { gt: new Date() } },
      });
      if (upcoming > 0) {
        return ok(
          `Status updated. ${upcoming} upcoming booking${upcoming === 1 ? "" : "s"} on this station ${upcoming === 1 ? "is" : "are"} not changed — reschedule or cancel from Bookings.`,
        );
      }
    }
    return ok("Status updated.");
  });
}

export async function deleteStation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z.object({ id: idField }).safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const { id } = parsed.data;

    const station = await db.gamingStation.findUnique({
      where: { id },
      select: { name: true, _count: { select: { bookings: true } } },
    });
    if (!station) return fail("Station not found.");
    if (station._count.bookings > 0) {
      return fail("This station has booking history, so it cannot be deleted. Set it to Disabled instead to hide it.");
    }

    await db.gamingStation.delete({ where: { id } });
    await audit({ actorId: user.id, action: "station.delete", entityType: "GamingStation", entityId: id, metadata: { name: station.name } });
    updateTag(TAGS.stations);
    redirect("/admin/stations");
  });
}

const consoleSchema = z.object({
  stationId: idField,
  platform: requiredText("Platform", 60, 2),
  model: optionalText(60),
  serialNumber: optionalText(60),
  controllers: requiredInt("Controllers", 0, 20),
  notes: optionalText(300),
});

export async function addConsole(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = consoleSchema.safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);

    const station = await db.gamingStation.findUnique({ where: { id: parsed.data.stationId }, select: { id: true } });
    if (!station) return fail("Station not found.");

    const created = await db.console.create({ data: parsed.data });
    await audit({ actorId: user.id, action: "console.create", entityType: "Console", entityId: created.id, metadata: { stationId: station.id } });
    updateTag(TAGS.stations);
    refresh();
    return ok("Hardware added.");
  });
}

export async function removeConsole(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z.object({ id: idField }).safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);

    const existing = await db.console.findUnique({ where: { id: parsed.data.id }, select: { id: true, stationId: true } });
    if (!existing) return fail("That hardware entry no longer exists.");

    await db.console.delete({ where: { id: existing.id } });
    await audit({ actorId: user.id, action: "console.delete", entityType: "Console", entityId: existing.id, metadata: { stationId: existing.stationId } });
    updateTag(TAGS.stations);
    refresh();
    return ok("Hardware removed.");
  });
}

/** Replaces the list of games available on a station. */
export async function setStationGames(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z.object({ stationId: idField }).safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const { stationId } = parsed.data;

    const requested = formData.getAll("gameIds").filter((v): v is string => typeof v === "string");
    const station = await db.gamingStation.findUnique({ where: { id: stationId }, select: { id: true } });
    if (!station) return fail("Station not found.");

    // Only ids that really exist are stored.
    const games = await db.game.findMany({ where: { id: { in: requested } }, select: { id: true } });

    await db.$transaction([
      db.stationGame.deleteMany({ where: { stationId } }),
      db.stationGame.createMany({ data: games.map((g) => ({ stationId, gameId: g.id })) }),
    ]);
    await audit({ actorId: user.id, action: "station.games", entityType: "GamingStation", entityId: stationId, metadata: { count: games.length } });
    updateTag(TAGS.stations);
    refresh();
    return ok(`${games.length} game${games.length === 1 ? "" : "s"} assigned.`);
  });
}

const issueSchema = z.object({
  stationId: idField,
  title: requiredText("Title", 100, 3),
  description: optionalText(1000),
  severity: z.enum(["LOW", "MEDIUM", "HIGH"]),
  consoleId: optionalText(60),
  setMaintenance: checkbox,
});

export async function logMaintenance(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = issueSchema.safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const { setMaintenance, consoleId, ...data } = parsed.data;

    const station = await db.gamingStation.findUnique({
      where: { id: data.stationId },
      select: { id: true, status: true, consoles: { select: { id: true } } },
    });
    if (!station) return fail("Station not found.");
    if (consoleId && !station.consoles.some((c) => c.id === consoleId)) {
      return fail("That hardware does not belong to this station.", { consoleId: ["Choose hardware from this station."] });
    }

    const record = await db.maintenanceRecord.create({
      data: { ...data, consoleId, reportedById: user.id },
    });
    await audit({ actorId: user.id, action: "maintenance.create", entityType: "MaintenanceRecord", entityId: record.id, metadata: { stationId: station.id, severity: data.severity } });

    if (setMaintenance && station.status === "AVAILABLE") {
      await db.gamingStation.update({ where: { id: station.id }, data: { status: "MAINTENANCE" } });
      await audit({ actorId: user.id, action: "station.status", entityType: "GamingStation", entityId: station.id, metadata: { from: "AVAILABLE", to: "MAINTENANCE" } });
      updateTag(TAGS.stations);
    }
    refresh();
    return ok(setMaintenance ? "Issue logged and station set to Maintenance." : "Issue logged.");
  });
}

const resolveSchema = z.object({
  id: idField,
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]),
  resolutionNote: optionalText(1000),
  setAvailable: checkbox,
});

export async function updateMaintenance(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction("maintenance.manage", async (user) => {
    const parsed = resolveSchema.safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const { id, status, resolutionNote, setAvailable } = parsed.data;

    const record = await db.maintenanceRecord.findUnique({
      where: { id },
      select: { id: true, stationId: true, station: { select: { status: true } } },
    });
    if (!record) return fail("That maintenance record no longer exists.");

    await db.maintenanceRecord.update({
      where: { id },
      data: {
        status,
        resolvedAt: status === "RESOLVED" ? new Date() : null,
        ...(status === "RESOLVED" ? { resolutionNote } : {}),
      },
    });
    await audit({ actorId: user.id, action: "maintenance.update", entityType: "MaintenanceRecord", entityId: id, metadata: { status } });

    let message = status === "RESOLVED" ? "Issue resolved." : status === "IN_PROGRESS" ? "Marked as in progress." : "Issue reopened.";
    if (status === "RESOLVED" && setAvailable && record.station.status === "MAINTENANCE") {
      const stillOpen = await db.maintenanceRecord.count({
        where: { stationId: record.stationId, status: { not: "RESOLVED" } },
      });
      if (stillOpen === 0) {
        await db.gamingStation.update({ where: { id: record.stationId }, data: { status: "AVAILABLE" } });
        await audit({ actorId: user.id, action: "station.status", entityType: "GamingStation", entityId: record.stationId, metadata: { from: "MAINTENANCE", to: "AVAILABLE" } });
        updateTag(TAGS.stations);
        message = "Issue resolved and station set back to Available.";
      } else {
        message = "Issue resolved. The station stays in Maintenance because other issues are still open.";
      }
    }
    refresh();
    return ok(message);
  });
}
