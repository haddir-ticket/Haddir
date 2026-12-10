import { auth } from "@/auth";
import { getProfileRole } from "@/lib/user-role";

export async function isCurrentUserAdmin(): Promise<boolean> {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  if (!email) return false;
  return (await getProfileRole(email)) === "admin";
}
