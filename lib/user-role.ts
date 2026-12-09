import { createClient } from "@supabase/supabase-js";

export type UserRole = "customer" | "organizer" | "admin";

const validRoles = new Set<UserRole>(["customer", "organizer", "admin"]);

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

    if (error || !data || !validRoles.has(data.role as UserRole)) return "customer";
    return data.role as UserRole;
  } catch {
    return "customer";
  }
}
