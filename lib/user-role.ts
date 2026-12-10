import { createClient } from "@supabase/supabase-js";

import { isUserRole, type UserRole } from "@/lib/roles";

export type { UserRole };

export async function getProfileRole(email: string): Promise<UserRole> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) return "customer";

  try {
    const supabase = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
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
