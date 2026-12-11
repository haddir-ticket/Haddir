const FAVORITES_KEY = "haddir-favorites";

export function getFavorites(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(FAVORITES_KEY) || "[]");
    if (!Array.isArray(value)) return [];
    return value.map((id) => typeof id === "number" ? (id >= 1 && id <= 8 ? `10000000-0000-4000-8000-${String(id).padStart(12, "0")}` : null) : typeof id === "string" ? id : null).filter((id): id is string => Boolean(id));
  } catch {
    return [];
  }
}

export function toggleFavorite(id: string): string[] {
  const current = getFavorites();
  const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("haddir:favorites-changed", { detail: next }));
  } catch {}
  return next;
}

/** Drop the browser copy after it has been moved to the table. */
export function clearLocalFavorites(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(FAVORITES_KEY);
    window.dispatchEvent(new CustomEvent("haddir:favorites-changed", { detail: [] }));
  } catch {}
}
