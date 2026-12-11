import { createClient } from "@supabase/supabase-js";

/**
 * Google hands us the person's name at sign-in and nothing ever stored it, so
 * the admin table read an empty profiles.full_name and printed «بلا اسم».
 * This writes it once, and never replaces a name that is already recorded:
 * an existing name was either set deliberately or captured on an earlier
 * sign-in, and a sign-in is not the place to argue with it.
 */
export async function captureProfileName(email?: string | null, name?: string | null): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const cleanEmail = (email ?? "").trim().toLowerCase();
  const cleanName = (name ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  if (!url || !serviceRoleKey || !cleanEmail || !cleanName) return;

  try {
    const supabase = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("user_id", cleanEmail)
      .maybeSingle();
    if (error || !data) return;
    if (String(data.full_name ?? "").trim()) return;
    await supabase.from("profiles").update({ full_name: cleanName }).eq("user_id", cleanEmail);
  } catch {
    /* never let this break a sign-in */
  }
}
