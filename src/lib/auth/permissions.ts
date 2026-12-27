/**
 * Roles and permissions. This list is the source for the seed script, which
 * writes it to the Role / Permission / RolePermission tables. At runtime the
 * permissions are read from the database, so an owner can later adjust them
 * without a code change.
 */

export const ROLE_KEYS = ["CUSTOMER", "STAFF", "ADMIN"] as const;
export type RoleKey = (typeof ROLE_KEYS)[number];

export const PERMISSIONS = {
  "dashboard.view": "See the admin overview with revenue figures",
  "bookings.view": "See bookings and customer contact details",
  "bookings.manage": "Confirm, cancel and reschedule bookings",
  "walkins.create": "Register walk-in customers",
  "sessions.manage": "Check in, start, extend and end sessions",
  "payments.record": "Record payments taken at the counter",
  "maintenance.report": "Report a problem with a station or console",
  "maintenance.manage": "Resolve maintenance records",
  "stations.manage": "Add and edit gaming stations and their prices",
  "games.manage": "Manage the game catalogue",
  "pricing.manage": "Manage packages, offers and coupons",
  "customers.view": "See the customer list and spending",
  "customers.manage": "Edit or suspend customer accounts",
  "reports.view": "See business reports",
  "settings.manage": "Change business settings and opening hours",
} as const;

export type PermissionKey = keyof typeof PERMISSIONS;

const STAFF_PERMISSIONS: PermissionKey[] = [
  "bookings.view",
  "walkins.create",
  "sessions.manage",
  "payments.record",
  "maintenance.report",
];

export const ROLE_DEFINITIONS: Record<
  RoleKey,
  { name: string; description: string; permissions: PermissionKey[] }
> = {
  CUSTOMER: {
    name: "Customer",
    description: "Books sessions and manages their own account",
    permissions: [],
  },
  STAFF: {
    name: "Staff",
    description: "Runs the floor: walk-ins, check-ins and sessions",
    permissions: STAFF_PERMISSIONS,
  },
  ADMIN: {
    name: "Administrator",
    description: "Full access to the business",
    permissions: Object.keys(PERMISSIONS) as PermissionKey[],
  },
};
