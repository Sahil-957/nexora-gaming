"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { fail, formValues, invalid, ok, type ActionState } from "@/lib/action-state";
import { normalisePhone } from "@/lib/format";
import { sendOtp, verifyOtp } from "@/lib/auth/otp";
import { verifyPassword } from "@/lib/auth/password";
import { createSession, destroySession } from "@/lib/auth/session";
import type { RoleKey } from "@/lib/auth/permissions";
import { audit } from "@/server/services/audit";

const phoneSchema = z
  .string()
  .trim()
  .transform((value, ctx) => {
    const phone = normalisePhone(value);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "Enter a valid 10-digit mobile number." });
      return z.NEVER;
    }
    return phone;
  });

function safeNext(next: string | undefined, fallback: string) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

/** Step 1 of customer sign-in: send a one-time code to the phone. */
export async function requestLoginOtp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({ phone: phoneSchema }).safeParse(formValues(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { phone } = parsed.data;

  const existing = await db.user.findUnique({
    where: { phone },
    select: { status: true, role: { select: { key: true } } },
  });
  if (existing?.status === "SUSPENDED") return fail("This account has been suspended. Please contact the venue.");

  const sent = await sendOtp(phone, "LOGIN");
  if (!sent.ok) return fail(sent.error);

  return ok("We sent a 6-digit code to your phone.", {
    phone,
    isNew: !existing,
    devCode: sent.devCode ?? null,
  });
}

const verifySchema = z.object({
  phone: phoneSchema,
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code."),
  name: z.string().trim().max(80).optional(),
  next: z.string().optional(),
});

/** Step 2: check the code, create the account on first sign-in, start a session. */
export async function verifyLoginOtp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = verifySchema.safeParse(formValues(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { phone, code, name, next } = parsed.data;

  let user = await db.user.findUnique({ where: { phone }, include: { role: true } });
  if (user?.status === "SUSPENDED") return fail("This account has been suspended.");
  if (!user && (!name || name.length < 2)) {
    return fail("Please tell us your name.", { name: ["Enter your name to create your account."] });
  }

  const verified = await verifyOtp(phone, "LOGIN", code);
  if (!verified.ok) return fail(verified.error, { code: [verified.error] });

  if (!user) {
    const role = await db.role.findUniqueOrThrow({ where: { key: "CUSTOMER" } });
    user = await db.user.create({
      data: {
        phone,
        roleId: role.id,
        phoneVerifiedAt: new Date(),
        profile: { create: { fullName: name! } },
      },
      include: { role: true },
    });
    await audit({ actorId: user.id, action: "auth.register", entityType: "User", entityId: user.id });
  } else if (!user.phoneVerifiedAt) {
    await db.user.update({ where: { id: user.id }, data: { phoneVerifiedAt: new Date() } });
  }

  await createSession(user.id, user.role.key as RoleKey);
  redirect(safeNext(next, "/account"));
}

const teamSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
  password: z.string().min(1, "Enter your password."),
});

const MAX_FAILED_LOGINS = 8;

/** Email + password sign-in for administrators and staff. */
export async function teamLogin(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = teamSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { email, password } = parsed.data;

  const recentFailures = await db.auditLog.count({
    where: {
      action: "auth.team_login_failed",
      entityId: email,
      createdAt: { gt: new Date(Date.now() - 15 * 60 * 1000) },
    },
  });
  if (recentFailures >= MAX_FAILED_LOGINS) {
    return fail("Too many failed attempts. Please wait 15 minutes and try again.");
  }

  const user = await db.user.findUnique({ where: { email }, include: { role: true } });
  const role = user?.role.key as RoleKey | undefined;
  const valid =
    user?.passwordHash && user.status === "ACTIVE" && (role === "ADMIN" || role === "STAFF")
      ? await verifyPassword(password, user.passwordHash)
      : false;

  if (!user || !valid) {
    await audit({ action: "auth.team_login_failed", entityType: "User", entityId: email });
    return fail("Incorrect email or password.");
  }

  await createSession(user.id, role!);
  await audit({ actorId: user.id, action: "auth.team_login", entityType: "User", entityId: user.id });
  redirect(role === "ADMIN" ? "/admin" : "/staff");
}

export async function logout() {
  await destroySession();
  redirect("/");
}
