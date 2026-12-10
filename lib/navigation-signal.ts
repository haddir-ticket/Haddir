export const NAVIGATING_EVENT = "haddir:navigating";

/**
 * Raises the app-wide loading overlay. Call it immediately before a navigation
 * that starts from a button or a clickable card (plain links are picked up
 * automatically).
 */
export function startNavigation() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(NAVIGATING_EVENT));
}
