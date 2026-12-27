"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { fail, formValues, invalid, ok, type ActionState } from "@/lib/action-state";
import { audit } from "@/server/services/audit";
import { TAGS } from "@/server/services/site";
import {
  adminAction,
  checkbox,
  idField,
  optionalInt,
  optionalText,
  requiredText,
  sortOrderField,
} from "@/server/services/admin-helpers";

const PERMISSION = "settings.manage" as const;

const testimonialSchema = z.object({
  id: z.string().trim().optional(),
  authorName: requiredText("Name", 80, 2),
  quote: requiredText("Review", 600, 10),
  rating: optionalInt("Rating", 1, 5),
  source: optionalText(60),
  isPublished: checkbox,
  sortOrder: sortOrderField,
});

/** Creates or updates a customer review shown on the home page. */
export async function saveTestimonial(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = testimonialSchema.safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const { id, ...data } = parsed.data;

    if (id) {
      const existing = await db.testimonial.findUnique({ where: { id }, select: { id: true } });
      if (!existing) return fail("That review no longer exists.");
      await db.testimonial.update({ where: { id }, data });
      await audit({ actorId: user.id, action: "testimonial.update", entityType: "Testimonial", entityId: id });
    } else {
      const created = await db.testimonial.create({ data });
      await audit({ actorId: user.id, action: "testimonial.create", entityType: "Testimonial", entityId: created.id });
    }
    updateTag(TAGS.content);
    refresh();
    return ok(id ? "Review saved." : "Review added.");
  });
}

export async function toggleTestimonial(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z.object({ id: idField }).safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);

    const item = await db.testimonial.findUnique({ where: { id: parsed.data.id }, select: { id: true, isPublished: true } });
    if (!item) return fail("That review no longer exists.");

    await db.testimonial.update({ where: { id: item.id }, data: { isPublished: !item.isPublished } });
    await audit({ actorId: user.id, action: "testimonial.toggle", entityType: "Testimonial", entityId: item.id, metadata: { isPublished: !item.isPublished } });
    updateTag(TAGS.content);
    refresh();
    return ok(item.isPublished ? "Review unpublished." : "Review published on the home page.");
  });
}

export async function deleteTestimonial(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z.object({ id: idField }).safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);

    const item = await db.testimonial.findUnique({ where: { id: parsed.data.id }, select: { id: true } });
    if (!item) return fail("That review no longer exists.");

    await db.testimonial.delete({ where: { id: item.id } });
    await audit({ actorId: user.id, action: "testimonial.delete", entityType: "Testimonial", entityId: item.id });
    updateTag(TAGS.content);
    refresh();
    return ok("Review deleted.");
  });
}

export async function setMessageStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z
      .object({ id: idField, status: z.enum(["NEW", "HANDLED"]) })
      .safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);

    const message = await db.contactMessage.findUnique({ where: { id: parsed.data.id }, select: { id: true } });
    if (!message) return fail("That message no longer exists.");

    await db.contactMessage.update({ where: { id: message.id }, data: { status: parsed.data.status } });
    await audit({ actorId: user.id, action: "message.status", entityType: "ContactMessage", entityId: message.id, metadata: { status: parsed.data.status } });
    refresh();
    return ok(parsed.data.status === "HANDLED" ? "Marked as handled." : "Marked as new.");
  });
}

export async function deleteMessage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z.object({ id: idField }).safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);

    const message = await db.contactMessage.findUnique({ where: { id: parsed.data.id }, select: { id: true } });
    if (!message) return fail("That message no longer exists.");

    await db.contactMessage.delete({ where: { id: message.id } });
    await audit({ actorId: user.id, action: "message.delete", entityType: "ContactMessage", entityId: message.id });
    refresh();
    return ok("Message deleted.");
  });
}
