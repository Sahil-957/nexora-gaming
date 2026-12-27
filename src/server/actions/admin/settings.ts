"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { fail, formValues, invalid, ok, type ActionState } from "@/lib/action-state";
import { normalisePhone } from "@/lib/format";
import { audit } from "@/server/services/audit";
import { TAGS } from "@/server/services/site";
import { parseHoursForm } from "@/server/services/admin-hours";
import {
  adminAction,
  checkbox,
  optionalHttpsUrl,
  optionalText,
  requiredInt,
  requiredText,
} from "@/server/services/admin-helpers";

const PERMISSION = "settings.manage" as const;

async function primaryLocation() {
  return db.location.findFirst({ where: { isPrimary: true }, select: { id: true } });
}

function saved(message: string): ActionState {
  updateTag(TAGS.settings);
  refresh();
  return ok(message);
}

// ───────────────────────── Business profile ─────────────────────────

const profileSchema = z.object({
  businessName: requiredText("Business name", 80, 2),
  tagline: optionalText(140),
  about: optionalText(2000),
  heroHeadline: optionalText(120),
  heroSubline: optionalText(240),
  announcement: optionalText(200),
});

export async function saveBusinessProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = profileSchema.safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);

    const location = await primaryLocation();
    if (!location) return fail("The venue location has not been set up.");

    await db.$transaction([
      db.businessSettings.update({ where: { locationId: location.id }, data: parsed.data }),
      db.location.update({ where: { id: location.id }, data: { name: parsed.data.businessName } }),
    ]);
    await audit({ actorId: user.id, action: "settings.profile", entityType: "BusinessSettings", entityId: location.id });
    return saved("Business profile saved.");
  });
}

// ───────────────────────── Contact ─────────────────────────

/** Optional Indian mobile number: empty → null, otherwise normalised to +91XXXXXXXXXX. */
const optionalPhone = z
  .string()
  .trim()
  .optional()
  .transform((value, ctx) => {
    if (!value) return null;
    const phone = normalisePhone(value);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "Enter a valid 10-digit mobile number, or leave empty." });
      return z.NEVER;
    }
    return phone;
  });

const contactSchema = z.object({
  phone: optionalPhone,
  whatsapp: optionalPhone,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(120)
    .optional()
    .transform((value, ctx) => {
      if (!value) return null;
      if (!z.email().safeParse(value).success) {
        ctx.addIssue({ code: "custom", message: "Enter a valid email address, or leave empty." });
        return z.NEVER;
      }
      return value;
    }),
  instagramUrl: optionalHttpsUrl(),
  googleMapsUrl: optionalHttpsUrl(500),
});

export async function saveContact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = contactSchema.safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);

    const location = await primaryLocation();
    if (!location) return fail("The venue location has not been set up.");

    await db.businessSettings.update({ where: { locationId: location.id }, data: parsed.data });
    await audit({ actorId: user.id, action: "settings.contact", entityType: "BusinessSettings", entityId: location.id });
    return saved("Contact details saved.");
  });
}

// ───────────────────────── Location ─────────────────────────

function optionalCoordinate(label: string, limit: number) {
  return z
    .string()
    .trim()
    .optional()
    .transform((value, ctx) => {
      if (!value) return null;
      const number = Number(value);
      if (!/^-?\d{1,3}(\.\d+)?$/.test(value) || Math.abs(number) > limit) {
        ctx.addIssue({ code: "custom", message: `${label} must be a number between -${limit} and ${limit}.` });
        return z.NEVER;
      }
      return number;
    });
}

const locationSchema = z
  .object({
    addressLine: optionalText(200),
    area: optionalText(80),
    city: optionalText(80),
    state: optionalText(80),
    postalCode: z
      .string()
      .trim()
      .optional()
      .transform((value, ctx) => {
        if (!value) return null;
        if (!/^\d{6}$/.test(value)) {
          ctx.addIssue({ code: "custom", message: "Enter a 6-digit PIN code, or leave empty." });
          return z.NEVER;
        }
        return value;
      }),
    latitude: optionalCoordinate("Latitude", 90),
    longitude: optionalCoordinate("Longitude", 180),
  })
  .refine((v) => (v.latitude === null) === (v.longitude === null), {
    path: ["longitude"],
    message: "Enter both latitude and longitude, or neither.",
  });

export async function saveLocation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = locationSchema.safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);

    const location = await primaryLocation();
    if (!location) return fail("The venue location has not been set up.");

    await db.location.update({ where: { id: location.id }, data: parsed.data });
    await audit({ actorId: user.id, action: "settings.location", entityType: "Location", entityId: location.id });
    return saved("Location saved.");
  });
}

// ───────────────────────── Booking rules ─────────────────────────

const rulesSchema = z
  .object({
    onlineBookingEnabled: checkbox,
    slotIntervalMinutes: z.enum(["15", "30", "60"], { error: "Choose 15, 30 or 60 minutes." }).transform(Number),
    minBookingMinutes: requiredInt("Shortest booking", 15, 720),
    maxBookingMinutes: requiredInt("Longest booking", 15, 720),
    maxAdvanceDays: requiredInt("Advance booking window", 0, 90),
    leadTimeMinutes: requiredInt("Lead time", 0, 1440),
    requireOtpForGuests: checkbox,
    membershipsEnabled: checkbox,
  })
  .superRefine((v, ctx) => {
    if (v.minBookingMinutes % v.slotIntervalMinutes !== 0) {
      ctx.addIssue({ code: "custom", path: ["minBookingMinutes"], message: `Must be a multiple of the ${v.slotIntervalMinutes}-minute slot.` });
    }
    if (v.maxBookingMinutes % v.slotIntervalMinutes !== 0) {
      ctx.addIssue({ code: "custom", path: ["maxBookingMinutes"], message: `Must be a multiple of the ${v.slotIntervalMinutes}-minute slot.` });
    }
    if (v.maxBookingMinutes < v.minBookingMinutes) {
      ctx.addIssue({ code: "custom", path: ["maxBookingMinutes"], message: "Cannot be shorter than the shortest booking." });
    }
  });

export async function saveBookingRules(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = rulesSchema.safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);

    const location = await primaryLocation();
    if (!location) return fail("The venue location has not been set up.");

    await db.businessSettings.update({ where: { locationId: location.id }, data: parsed.data });
    await audit({ actorId: user.id, action: "settings.booking_rules", entityType: "BusinessSettings", entityId: location.id, metadata: parsed.data });
    return saved("Booking rules saved.");
  });
}

// ───────────────────────── Opening hours ─────────────────────────

export async function saveOpeningHours(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = parseHoursForm(formValues(formData));
    if (!parsed.ok) return fail("Please check the highlighted times.", parsed.fieldErrors);
    if (parsed.rows.every((row) => row.isClosed)) {
      return fail("The venue cannot be closed every day. To pause bookings, switch off online booking instead.");
    }

    const location = await primaryLocation();
    if (!location) return fail("The venue location has not been set up.");

    await db.$transaction(
      parsed.rows.map((row) =>
        db.operatingHours.upsert({
          where: { locationId_dayOfWeek: { locationId: location.id, dayOfWeek: row.dayOfWeek } },
          create: { locationId: location.id, ...row },
          update: { isClosed: row.isClosed, opensAt: row.opensAt, closesAt: row.closesAt },
        }),
      ),
    );
    await audit({ actorId: user.id, action: "settings.hours", entityType: "Location", entityId: location.id, metadata: { hours: parsed.rows } });
    return saved("Opening hours saved.");
  });
}
