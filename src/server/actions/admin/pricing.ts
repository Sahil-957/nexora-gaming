"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { fail, formValues, invalid, ok, type ActionState } from "@/lib/action-state";
import { addDays, isDateStr, zonedToUtc } from "@/lib/time";
import { audit } from "@/server/services/audit";
import { getSite, TAGS } from "@/server/services/site";
import {
  adminAction,
  checkbox,
  idField,
  optionalInt,
  optionalMoney,
  optionalText,
  requiredText,
  sortOrderField,
} from "@/server/services/admin-helpers";

const PERMISSION = "pricing.manage" as const;

const itemSchema = z.object({
  id: z.string().trim().optional(),
  kind: z.enum(["PACKAGE", "OFFER", "MEMBERSHIP"]),
  name: requiredText("Name", 80, 2),
  description: optionalText(400),
  price: optionalMoney(1_000_000),
  durationMinutes: optionalInt("Duration", 15, 60 * 24 * 366),
  badge: optionalText(30),
  isActive: checkbox,
  sortOrder: sortOrderField,
});

/** Creates or updates a package, offer or membership shown on the pricing page. */
export async function savePricingItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = itemSchema.safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const { id, ...data } = parsed.data;

    if (id) {
      const existing = await db.pricingItem.findUnique({ where: { id }, select: { id: true } });
      if (!existing) return fail("That item no longer exists.");
      // The kind is fixed once created; it decides which list the item lives in.
      const { kind: _kind, ...changes } = data;
      void _kind;
      await db.pricingItem.update({ where: { id }, data: changes });
      await audit({ actorId: user.id, action: "pricing.update", entityType: "PricingItem", entityId: id, metadata: { price: data.price } });
    } else {
      const location = await db.location.findFirst({ where: { isPrimary: true }, select: { id: true } });
      if (!location) return fail("The venue location has not been set up.");
      const created = await db.pricingItem.create({ data: { ...data, locationId: location.id } });
      await audit({ actorId: user.id, action: "pricing.create", entityType: "PricingItem", entityId: created.id, metadata: { kind: data.kind, name: data.name } });
    }
    updateTag(TAGS.pricing);
    refresh();
    return ok(id ? "Saved." : "Added.");
  });
}

export async function togglePricingItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z.object({ id: idField }).safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);

    const item = await db.pricingItem.findUnique({ where: { id: parsed.data.id }, select: { id: true, isActive: true } });
    if (!item) return fail("That item no longer exists.");

    await db.pricingItem.update({ where: { id: item.id }, data: { isActive: !item.isActive } });
    await audit({ actorId: user.id, action: "pricing.toggle", entityType: "PricingItem", entityId: item.id, metadata: { isActive: !item.isActive } });
    updateTag(TAGS.pricing);
    refresh();
    return ok(item.isActive ? "Hidden from the pricing page." : "Now showing on the pricing page.");
  });
}

export async function deletePricingItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z.object({ id: idField }).safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);

    const item = await db.pricingItem.findUnique({ where: { id: parsed.data.id }, select: { id: true, name: true } });
    if (!item) return fail("That item no longer exists.");

    await db.pricingItem.delete({ where: { id: item.id } });
    await audit({ actorId: user.id, action: "pricing.delete", entityType: "PricingItem", entityId: item.id, metadata: { name: item.name } });
    updateTag(TAGS.pricing);
    refresh();
    return ok(`${item.name} deleted.`);
  });
}

// ───────────────────────── Coupons ─────────────────────────

const optionalDate = z
  .string()
  .trim()
  .optional()
  .transform((value, ctx) => {
    if (!value) return null;
    if (!isDateStr(value)) {
      ctx.addIssue({ code: "custom", message: "Choose a valid date." });
      return z.NEVER;
    }
    return value;
  });

const couponSchema = z
  .object({
    id: z.string().trim().optional(),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{3,20}$/, "Use 3–20 letters and digits, no spaces."),
    description: optionalText(200),
    type: z.enum(["PERCENT", "FIXED"]),
    value: optionalMoney(1_000_000),
    maxDiscount: optionalMoney(1_000_000),
    minAmount: optionalMoney(1_000_000),
    startsOn: optionalDate,
    endsOn: optionalDate,
    usageLimit: optionalInt("Usage limit", 1, 1_000_000),
    isActive: checkbox,
  })
  .superRefine((v, ctx) => {
    if (v.value === null || v.value <= 0) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "Enter a value greater than 0." });
    } else if (v.type === "PERCENT" && (v.value < 1 || v.value > 100)) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "A percentage must be between 1 and 100." });
    }
    if (v.maxDiscount !== null && v.maxDiscount <= 0) {
      ctx.addIssue({ code: "custom", path: ["maxDiscount"], message: "Must be greater than 0, or leave empty." });
    }
    if (v.startsOn && v.endsOn && v.endsOn < v.startsOn) {
      ctx.addIssue({ code: "custom", path: ["endsOn"], message: "The end date is before the start date." });
    }
  });

/**
 * Creates or updates a coupon. Dates are whole days in the venue's time zone:
 * `startsAt` is the first instant of the start day and `endsAt` the last
 * millisecond of the end day, so a coupon is valid while
 * `startsAt <= now <= endsAt`.
 */
export async function saveCoupon(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = couponSchema.safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const { id, startsOn, endsOn, value, maxDiscount, ...rest } = parsed.data;

    const duplicate = await db.coupon.findFirst({
      where: { code: rest.code, ...(id ? { id: { not: id } } : {}) },
      select: { id: true },
    });
    if (duplicate) return fail("That code is already in use.", { code: ["That code is already in use."] });

    const { timezone } = (await getSite()).location;
    const data = {
      ...rest,
      value: value!,
      // A cap only makes sense for percentage coupons.
      maxDiscount: rest.type === "PERCENT" ? maxDiscount : null,
      startsAt: startsOn ? zonedToUtc(startsOn, 0, timezone) : null,
      endsAt: endsOn ? new Date(zonedToUtc(addDays(endsOn, 1), 0, timezone).getTime() - 1) : null,
    };

    if (id) {
      const existing = await db.coupon.findUnique({ where: { id }, select: { id: true } });
      if (!existing) return fail("That coupon no longer exists.");
      await db.coupon.update({ where: { id }, data });
      await audit({ actorId: user.id, action: "coupon.update", entityType: "Coupon", entityId: id, metadata: { code: data.code } });
    } else {
      const created = await db.coupon.create({ data });
      await audit({ actorId: user.id, action: "coupon.create", entityType: "Coupon", entityId: created.id, metadata: { code: data.code, type: data.type, value: data.value } });
    }
    updateTag(TAGS.pricing);
    refresh();
    return ok(id ? "Coupon saved." : "Coupon created.");
  });
}

export async function toggleCoupon(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z.object({ id: idField }).safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);

    const coupon = await db.coupon.findUnique({ where: { id: parsed.data.id }, select: { id: true, isActive: true, code: true } });
    if (!coupon) return fail("That coupon no longer exists.");

    await db.coupon.update({ where: { id: coupon.id }, data: { isActive: !coupon.isActive } });
    await audit({ actorId: user.id, action: "coupon.toggle", entityType: "Coupon", entityId: coupon.id, metadata: { isActive: !coupon.isActive } });
    updateTag(TAGS.pricing);
    refresh();
    return ok(coupon.isActive ? `${coupon.code} switched off.` : `${coupon.code} switched on.`);
  });
}

export async function deleteCoupon(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z.object({ id: idField }).safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);

    const coupon = await db.coupon.findUnique({ where: { id: parsed.data.id }, select: { id: true, code: true } });
    if (!coupon) return fail("That coupon no longer exists.");

    // Bookings that used it keep their discount; only the link to the coupon is cleared.
    await db.coupon.delete({ where: { id: coupon.id } });
    await audit({ actorId: user.id, action: "coupon.delete", entityType: "Coupon", entityId: coupon.id, metadata: { code: coupon.code } });
    updateTag(TAGS.pricing);
    refresh();
    return ok(`${coupon.code} deleted.`);
  });
}
