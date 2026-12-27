"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { fail, formValues, invalid, ok, type ActionState } from "@/lib/action-state";
import { hashPassword } from "@/lib/auth/password";
import { audit } from "@/server/services/audit";
import { adminAction, idField, requiredText } from "@/server/services/admin-helpers";

// Creating accounts that can sign in to the admin is the most sensitive
// action in the app, so it sits behind the settings permission (admins only).
const PERMISSION = "settings.manage" as const;

const passwordField = z
  .string({ error: "Enter a password." })
  .min(10, "Use at least 10 characters.")
  .max(200, "Use 200 characters or fewer.");

const memberSchema = z.object({
  fullName: requiredText("Name", 80, 2),
  email: z.string().trim().toLowerCase().max(120).pipe(z.email("Enter a valid email address.")),
  role: z.enum(["STAFF", "ADMIN"], { error: "Choose a role." }),
  password: passwordField,
});

export async function addTeamMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = memberSchema.safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const { fullName, email, role, password } = parsed.data;

    const taken = await db.user.findUnique({ where: { email }, select: { id: true } });
    if (taken) return fail("That email is already in use.", { email: ["That email already belongs to an account."] });

    const roleRow = await db.role.findUnique({ where: { key: role }, select: { id: true } });
    if (!roleRow) return fail("Roles have not been set up. Run the database seed first.");

    const created = await db.user.create({
      data: {
        email,
        passwordHash: await hashPassword(password),
        roleId: roleRow.id,
        profile: { create: { fullName } },
      },
    });
    await audit({ actorId: user.id, action: "team.create", entityType: "User", entityId: created.id, metadata: { role } });
    refresh();
    return ok(`${fullName} can now sign in at /team-login.`);
  });
}

async function loadMember(id: string) {
  return db.user.findFirst({
    where: { id, role: { key: { in: ["ADMIN", "STAFF"] } } },
    select: { id: true, status: true, role: { select: { key: true } }, profile: { select: { fullName: true } } },
  });
}

/** Deactivates (and signs out) or reactivates a team member. */
export async function setTeamMemberStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z
      .object({ id: idField, status: z.enum(["ACTIVE", "SUSPENDED"]) })
      .safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const { id, status } = parsed.data;

    const member = await loadMember(id);
    if (!member) return fail("Team member not found.");
    if (member.status === status) return ok();

    if (status === "SUSPENDED") {
      if (member.id === user.id) return fail("You cannot deactivate your own account.");
      if (member.role.key === "ADMIN") {
        const otherAdmins = await db.user.count({
          where: { role: { key: "ADMIN" }, status: "ACTIVE", id: { not: member.id } },
        });
        if (otherAdmins === 0) return fail("This is the last active administrator and cannot be deactivated.");
      }
    }

    await db.$transaction([
      db.user.update({ where: { id }, data: { status } }),
      ...(status === "SUSPENDED" ? [db.session.deleteMany({ where: { userId: id } })] : []),
    ]);
    await audit({ actorId: user.id, action: status === "SUSPENDED" ? "team.deactivate" : "team.reactivate", entityType: "User", entityId: id });
    refresh();
    return ok(status === "SUSPENDED" ? "Account deactivated and signed out." : "Account reactivated.");
  });
}

/** Sets a new password for a team member and signs them out of other devices. */
export async function resetTeamPassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z.object({ id: idField, password: passwordField }).safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const { id, password } = parsed.data;

    const member = await loadMember(id);
    if (!member) return fail("Team member not found.");

    await db.$transaction([
      db.user.update({ where: { id }, data: { passwordHash: await hashPassword(password) } }),
      // Every existing session for that account ends, including the admin's own.
      db.session.deleteMany({ where: { userId: id } }),
    ]);
    await audit({ actorId: user.id, action: "team.password_reset", entityType: "User", entityId: id });
    refresh();
    return ok(
      id === user.id
        ? "Password changed. You have been signed out; sign in again with the new password."
        : `Password changed for ${member.profile?.fullName ?? "the team member"}. They have been signed out.`,
    );
  });
}
