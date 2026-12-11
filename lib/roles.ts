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
 * The screens that ask "may this person do this job", in one place each, so the
 * route and its test agree on the answer. Every one of them includes the
 * dashboard roles, because the owner and the administrative supervisor can do
 * everything.
 */
export function canScanTickets(role: UserRole | null | undefined): boolean {
  return canUseDashboard(role) || role === "organizer" || role === "event_supervisor";
}

export function canReviewBookings(role: UserRole | null | undefined): boolean {
  return canUseDashboard(role) || role === "event_supervisor";
}

export function canViewAdvertiserDashboards(role: UserRole | null | undefined): boolean {
  return canUseDashboard(role) || role === "advertiser";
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

/**
 * Where a signed-in person belongs when they open a screen their role cannot
 * use: the same place the drawer sends them, and the home page for a customer.
 *
 * null means there is nowhere better to send them, and the screen keeps its own
 * message. A screen that gates on this must compare against its own path before
 * moving, or a role whose destination is that same screen would loop.
 */
export function roleHome(role: UserRole | null | undefined): string | null {
  if (!role) return null;
  if (role === "customer") return "/";
  return ROLE_WORKSPACE_ENTRY[role]?.href ?? null;
}

export const ROLE_WORKSPACE_ENTRY: Partial<Record<UserRole, RoleWorkspaceEntry>> = {
  owner: DASHBOARD_ENTRY,
  admin_supervisor: DASHBOARD_ENTRY,
  event_supervisor: { label: "مراجعة الحجوزات", href: "/admin/bookings" },
  advertiser: { label: "لوحة المتابعة", href: "/advertiser" },
  organizer: { label: "مسح التذاكر", href: "/role/organizer" },
};
