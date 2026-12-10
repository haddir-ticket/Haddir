export type UserRole =
  | "customer"
  | "owner"
  | "admin_supervisor"
  | "event_supervisor"
  | "organizer"
  | "advertiser";

export const USER_ROLES: readonly UserRole[] = [
  "customer",
  "owner",
  "admin_supervisor",
  "event_supervisor",
  "organizer",
  "advertiser",
];

export const ROLE_LABELS: Record<UserRole, string> = {
  customer: "مستخدم عادي",
  owner: "المالك",
  admin_supervisor: "المشرف الاداري",
  event_supervisor: "مشرف الفعالية",
  organizer: "المنظم (البواب)",
  advertiser: "المعلن",
};

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && (USER_ROLES as readonly string[]).includes(value);
}

/** The owner and the administrative supervisor share the dashboard. */
export const DASHBOARD_ROLES: readonly UserRole[] = ["owner", "admin_supervisor"];

export function canUseDashboard(role: UserRole | null | undefined): boolean {
  return role === "owner" || role === "admin_supervisor";
}

/**
 * The one permission difference between the owner and the administrative
 * supervisor: a supervisor cannot change the owner's role, and cannot hand the
 * owner role to anyone else. The owner can change any role.
 */
export function canChangeRole(
  actorRole: UserRole | null | undefined,
  targetRole: UserRole,
  nextRole: UserRole,
): boolean {
  if (actorRole === "owner") return true;
  if (actorRole !== "admin_supervisor") return false;
  if (targetRole === "owner") return false;
  if (nextRole === "owner") return false;
  return true;
}

export type RoleWorkspaceEntry = { label: string; href: string };

/**
 * The single role workspace entry in the drawer. A customer sees nothing, and
 * the owner and the administrative supervisor share one entry.
 */
const DASHBOARD_ENTRY: RoleWorkspaceEntry = { label: "لوحة التحكم", href: "/admin" };

export const ROLE_WORKSPACE_ENTRY: Partial<Record<UserRole, RoleWorkspaceEntry>> = {
  owner: DASHBOARD_ENTRY,
  admin_supervisor: DASHBOARD_ENTRY,
  event_supervisor: { label: "مراجعة الحجوزات", href: "/admin/bookings" },
  // These two routes arrive with the organizer-scan-ui and owner-dashboard
  // branches; the batch patch must be applied after those merges.
  advertiser: { label: "لوحة المتابعة", href: "/advertiser" },
  organizer: { label: "مسح التذاكر", href: "/role/organizer" },
};
