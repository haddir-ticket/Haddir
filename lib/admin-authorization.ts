import { auth } from "@/auth";
import { canUseDashboard } from "@/lib/roles";
import { getProfileRole, type UserRole } from "@/lib/user-role";

export async function getCurrentUserRole(): Promise<UserRole | null> {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  if (!email) return null;
  return getProfileRole(email);
}

/** The dashboard belongs to the owner and the administrative supervisor. */
export async function isCurrentUserAdmin(): Promise<boolean> {
  return canUseDashboard(await getCurrentUserRole());
}

/** The bookings review screen is for the dashboard roles and the event supervisor. */
export async function isCurrentUserBookingsReviewer(): Promise<boolean> {
  const role = await getCurrentUserRole();
  return canUseDashboard(role) || role === "event_supervisor";
}
