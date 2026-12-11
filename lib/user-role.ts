
import { isUserRole, type UserRole } from "@/lib/roles";
import { adminClient } from "@/lib/supabase-admin";

export type { UserRole };

export async function getProfileRole(email: string): Promise<UserRole> {
  const supabase = adminClient();
  if (!supabase) return "customer";

  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("role")
      .eq("user_id", email.trim().toLowerCase())
      .maybeSingle();

    if (error || !data) return "customer";
    // Rows written before the six-role migration still say "admin": they are the owner.
    if (data.role === "admin") return "owner";
    if (!isUserRole(data.role)) return "customer";
    return data.role;
  } catch {
    return "customer";
  }
}
