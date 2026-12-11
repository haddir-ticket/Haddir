"use client";

export type Profile = { name: string; phone: string };

const EMPTY: Profile = { name: "", phone: "" };

/** The signed-in person's profile, or null when there is nobody signed in. */
export async function fetchProfile(): Promise<Profile | null> {
  try {
    const response = await fetch("/api/profile", { cache: "no-store" });
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== "object") return null;
    const { name, phone } = payload as { name?: unknown; phone?: unknown };
    return {
      name: typeof name === "string" ? name : "",
      phone: typeof phone === "string" ? phone : "",
    };
  } catch {
    return null;
  }
}

/** Save the profile. Throws with the server's own wording when it refuses. */
export async function saveProfile(profile: Profile): Promise<Profile> {
  const response = await fetch("/api/profile", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload && typeof payload === "object" ? (payload as { error?: unknown }).error : null;
    throw new Error(typeof message === "string" && message ? message : "تعذر حفظ الملف الشخصي");
  }
  const { name, phone } = (payload ?? {}) as { name?: unknown; phone?: unknown };
  return {
    name: typeof name === "string" ? name : profile.name,
    phone: typeof phone === "string" ? phone : profile.phone,
  };
}

export { EMPTY as emptyProfile };
