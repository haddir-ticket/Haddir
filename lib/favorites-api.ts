"use client";

/** Server-side favourites. Every call is scoped to the signed-in email by the API. */
export async function fetchFavorites(): Promise<string[]> {
  try {
    const response = await fetch("/api/favorites", { cache: "no-store" });
    if (!response.ok) return [];
    const payload: unknown = await response.json();
    const list = payload && typeof payload === "object" ? (payload as { favorites?: unknown }).favorites : null;
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export async function addFavorite(eventId: string): Promise<void> {
  await fetch("/api/favorites", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ eventId }),
  }).catch(() => undefined);
}

export async function removeFavorite(eventId: string): Promise<void> {
  await fetch(`/api/favorites?eventId=${encodeURIComponent(eventId)}`, { method: "DELETE" }).catch(() => undefined);
}

/** One-time move of the old localStorage list into the table. */
export async function importFavorites(eventIds: string[]): Promise<boolean> {
  if (!eventIds.length) return true;
  try {
    const response = await fetch("/api/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ import: eventIds }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
