import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { randomToken, sha256 } from "./password";
import type { PermissionKey, RoleKey } from "./permissions";

const COOKIE_NAME = "nx_session";
const CUSTOMER_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const TEAM_TTL_MS = 12 * 60 * 60 * 1000;

export type CurrentUser = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  role: RoleKey;
  permissions: PermissionKey[];
};

export async function createSession(userId: string, role: RoleKey) {
  const token = randomToken();
  const ttl = role === "CUSTOMER" ? CUSTOMER_TTL_MS : TEAM_TTL_MS;
  const expiresAt = new Date(Date.now() + ttl);
  const userAgent = (await headers()).get("user-agent")?.slice(0, 250) ?? null;

  await db.session.create({
    data: { tokenHash: sha256(token), userId, expiresAt, userAgent },
  });
  await db.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });

  (await cookies()).set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (token) {
    await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
    store.delete(COOKIE_NAME);
  }
}

/**
 * The signed-in user for this request, or null. Looked up in the database on
 * every request (deduplicated per render), so suspending an account or
 * changing a role takes effect immediately.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: {
      user: {
        include: {
          profile: { select: { fullName: true } },
          role: { include: { permissions: { include: { permission: true } } } },
        },
      },
    },
  });

  if (!session || session.expiresAt.getTime() < Date.now()) return null;
  if (session.user.status !== "ACTIVE") return null;

  const { user } = session;
  return {
    id: user.id,
    name: user.profile?.fullName ?? "",
    phone: user.phone,
    email: user.email,
    role: user.role.key as RoleKey,
    permissions: user.role.permissions.map((rp) => rp.permission.key as PermissionKey),
  };
});

export function can(user: CurrentUser | null, permission: PermissionKey) {
  return Boolean(user?.permissions.includes(permission));
}

export function isTeam(user: CurrentUser | null) {
  return user?.role === "ADMIN" || user?.role === "STAFF";
}

/** For customer pages. Sends visitors to the phone login. */
export async function requireCustomer(next = "/account") {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

/** For admin and staff pages. Sends visitors to the team login. */
export async function requireTeam() {
  const user = await getCurrentUser();
  if (!user || !isTeam(user)) redirect("/team-login");
  return user;
}

/** For pages: redirects when the permission is missing. */
export async function requirePermission(permission: PermissionKey) {
  const user = await requireTeam();
  if (!can(user, permission)) redirect(user.role === "STAFF" ? "/staff" : "/admin");
  return user;
}

export class AuthorizationError extends Error {
  constructor(message = "You do not have permission to do that.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

/** For server actions and route handlers: throws instead of redirecting. */
export async function assertPermission(permission: PermissionKey) {
  const user = await getCurrentUser();
  if (!user || !can(user, permission)) throw new AuthorizationError();
  return user;
}
