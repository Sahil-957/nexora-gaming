"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { fail, formValues, invalid, ok, type ActionState } from "@/lib/action-state";
import { audit } from "@/server/services/audit";
import { adminAction, idField, optionalText } from "@/server/services/admin-helpers";

const PERMISSION = "customers.manage" as const;

async function loadCustomer(id: string) {
  return db.user.findFirst({
    where: { id, role: { key: "CUSTOMER" } },
    select: { id: true, status: true, profile: { select: { fullName: true } } },
  });
}

export async function saveCustomerNotes(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z.object({ id: idField, notes: optionalText(2000) }).safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);

    const customer = await loadCustomer(parsed.data.id);
    if (!customer) return fail("Customer not found.");

    await db.userProfile.upsert({
      where: { userId: customer.id },
      create: { userId: customer.id, fullName: customer.profile?.fullName ?? "", notes: parsed.data.notes },
      update: { notes: parsed.data.notes },
    });
    await audit({ actorId: user.id, action: "customer.notes", entityType: "User", entityId: customer.id });
    refresh();
    return ok("Notes saved.");
  });
}

/** Suspends or reactivates a customer. Suspending signs them out everywhere. */
export async function setCustomerStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return adminAction(PERMISSION, async (user) => {
    const parsed = z
      .object({ id: idField, status: z.enum(["ACTIVE", "SUSPENDED"]) })
      .safeParse(formValues(formData));
    if (!parsed.success) return invalid(parsed.error);
    const { id, status } = parsed.data;

    const customer = await loadCustomer(id);
    if (!customer) return fail("Customer not found.");
    if (customer.status === status) return ok();

    await db.$transaction([
      db.user.update({ where: { id }, data: { status } }),
      ...(status === "SUSPENDED" ? [db.session.deleteMany({ where: { userId: id } })] : []),
    ]);
    await audit({ actorId: user.id, action: status === "SUSPENDED" ? "customer.suspend" : "customer.reactivate", entityType: "User", entityId: id });
    refresh();
    return ok(status === "SUSPENDED" ? "Account suspended and signed out." : "Account reactivated.");
  });
}
