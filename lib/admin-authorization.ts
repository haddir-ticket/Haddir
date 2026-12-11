import { auth } from "@/auth";
import { canReviewBookings, canUseDashboard } from "@/lib/roles";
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
  return canReviewBookings(await getCurrentUserRole());
}
