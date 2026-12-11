import { adminClient } from "@/lib/supabase-admin";

/**
 * Google is the only place a person's name exists, and the profile row is the
 * only place the dashboard can see them at all: it is the table the users
 * screen lists and the row a role is attached to. So the row is created on the
 * first sign-in, with whatever the provider gave us, and a name is filled in
 * later only when the row has none — a sign-in is not the place to overwrite a
 * name somebody chose.
 *
 * The phone stays empty here. It arrives when the person books, or when they
 * fill it in on the settings screen, and profiles.phone allows that since
 * migration 16.
 */
export async function ensureProfile(email?: string | null, name?: string | null): Promise<void> {
  const cleanEmail = (email ?? "").trim().toLowerCase();
  if (!cleanEmail) return;
  const cleanName = (name ?? "").trim().replace(/\s+/g, " ").slice(0, 120);

  const supabase = adminClient();
  if (!supabase) return;

  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("user_id", cleanEmail)
      .maybeSingle();
    if (error) return;

    if (!data) {
      await supabase.from("profiles").insert({ user_id: cleanEmail, full_name: cleanName || null });
      return;
    }

    if (cleanName && !String(data.full_name ?? "").trim()) {
      await supabase.from("profiles").update({ full_name: cleanName }).eq("user_id", cleanEmail);
    }
  } catch {
    /* never let this break a sign-in */
  }
}
