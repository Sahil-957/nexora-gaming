import "server-only";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { fail, type ActionState } from "@/lib/action-state";
import { assertPermission, AuthorizationError, type CurrentUser } from "@/lib/auth/session";
import type { PermissionKey } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { slugify } from "@/lib/format";

/**
 * Wraps an admin server action: checks the permission against the database
 * first, turns authorization failures into a form error and never leaks an
 * unexpected exception to the client.
 */
export async function adminAction(
  permission: PermissionKey,
  run: (user: CurrentUser) => Promise<ActionState>,
): Promise<ActionState> {
  try {
    const user = await assertPermission(permission);
    return await run(user);
  } catch (error) {
    unstable_rethrow(error); // redirects and notFound must pass through
    if (error instanceof AuthorizationError) return fail(error.message);
    console.error("[admin action]", error);
    return fail("Something went wrong. Please try again.");
  }
}

// ───────────── Zod building blocks for FormData strings ─────────────

export const idField = z.string().trim().min(1, "Missing id.").max(60);

export function requiredText(label: string, max: number, min = 1) {
  return z
    .string({ error: `${label} is required.` })
    .trim()
    .min(min, min > 1 ? `${label} must be at least ${min} characters.` : `${label} is required.`)
    .max(max, `${label} must be ${max} characters or fewer.`);
}

/** Optional text: empty → null. */
export function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer.`)
    .optional()
    .transform((value) => (value ? value : null));
}

/** Optional money: empty → null ("not set"), otherwise a non-negative number with ≤ 2 decimals. */
export function optionalMoney(max = 1_000_000) {
  return z
    .string()
    .trim()
    .optional()
    .transform((value, ctx) => {
      if (!value) return null;
      if (!/^\d{1,9}(\.\d{1,2})?$/.test(value)) {
        ctx.addIssue({ code: "custom", message: "Enter an amount like 150 or 149.50." });
        return z.NEVER;
      }
      const amount = Number(value);
      if (amount > max) {
        ctx.addIssue({ code: "custom", message: `Must be ${max} or less.` });
        return z.NEVER;
      }
      return amount;
    });
}

export function requiredInt(label: string, min: number, max: number) {
  return z
    .string({ error: `${label} is required.` })
    .trim()
    .transform((value, ctx) => {
      if (!/^-?\d+$/.test(value)) {
        ctx.addIssue({ code: "custom", message: `${label} must be a whole number.` });
        return z.NEVER;
      }
      const number = Number(value);
      if (number < min || number > max) {
        ctx.addIssue({ code: "custom", message: `${label} must be between ${min} and ${max}.` });
        return z.NEVER;
      }
      return number;
    });
}

export function optionalInt(label: string, min: number, max: number) {
  return z
    .string()
    .trim()
    .optional()
    .transform((value, ctx) => {
      if (!value) return null;
      if (!/^-?\d+$/.test(value)) {
        ctx.addIssue({ code: "custom", message: `${label} must be a whole number.` });
        return z.NEVER;
      }
      const number = Number(value);
      if (number < min || number > max) {
        ctx.addIssue({ code: "custom", message: `${label} must be between ${min} and ${max}.` });
        return z.NEVER;
      }
      return number;
    });
}

/** HTML checkbox: present ("on") → true, absent → false. */
export const checkbox = z
  .string()
  .optional()
  .transform((value) => value === "on" || value === "true");

export const sortOrderField = z
  .string()
  .trim()
  .optional()
  .transform((value, ctx) => {
    if (!value) return 0;
    if (!/^\d{1,4}$/.test(value)) {
      ctx.addIssue({ code: "custom", message: "Use a whole number from 0 to 9999." });
      return z.NEVER;
    }
    return Number(value);
  });

/** Optional https URL: empty → null. */
export function optionalHttpsUrl(max = 300) {
  return z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value, ctx) => {
      if (!value) return null;
      try {
        const url = new URL(value);
        if (url.protocol !== "https:") throw new Error("not https");
        return url.toString();
      } catch {
        ctx.addIssue({ code: "custom", message: "Enter a full link starting with https://" });
        return z.NEVER;
      }
    });
}

/** A slug that is unique in the given table, adding -2, -3 … on collision. */
export async function uniqueSlug(
  table: "gamingStation" | "game" | "gameCategory",
  name: string,
  excludeId?: string,
) {
  const base = slugify(name).slice(0, 60);
  for (let suffix = 1; suffix < 200; suffix++) {
    const slug = suffix === 1 ? base : `${base}-${suffix}`;
    const where = { slug, ...(excludeId ? { id: { not: excludeId } } : {}) };
    const clash =
      table === "gamingStation"
        ? await db.gamingStation.findFirst({ where, select: { id: true } })
        : table === "game"
          ? await db.game.findFirst({ where, select: { id: true } })
          : await db.gameCategory.findFirst({ where, select: { id: true } });
    if (!clash) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}
