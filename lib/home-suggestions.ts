import type { SupabaseEventItem } from "@/lib/events";

/**
 * The suggestion chips under the search box, taken from the catalogue itself.
 * A fixed list goes stale the moment the events change: it offered «ورش» when
 * nothing on the site contained that word, so tapping it could never match.
 * Categories come first because they are what a person searches for, then the
 * cities, most common first, and only values that exist in at least one event.
 */
export function homeSuggestions(events: SupabaseEventItem[], limit = 4): string[] {
  const counts = new Map<string, { value: string; count: number; order: number }>();
  const bump = (raw: string | undefined, order: number) => {
    const value = (raw ?? "").trim();
    if (!value) return;
    const existing = counts.get(value);
    if (existing) existing.count += 1;
    else counts.set(value, { value, count: 1, order });
  };
  events.forEach((event, index) => bump(event.category, index * 2));
  events.forEach((event, index) => bump(event.city, index * 2 + 1));

  const cities = new Set(events.map((event) => (event.city ?? "").trim()).filter(Boolean));
  const sorted = [...counts.values()].sort((a, b) => b.count - a.count || a.order - b.order);
  const categories = sorted.filter((entry) => !cities.has(entry.value)).map((entry) => entry.value);
  const places = sorted.filter((entry) => cities.has(entry.value)).map((entry) => entry.value);
  return [...categories, ...places].slice(0, limit);
}

/**
 * A search looks through every event, the featured ones included: a category
 * that only a featured event carries used to return nothing at all. With no
 * search term the list hides what the carousel already shows, so an event never
 * appears twice on the same screen.
 */
export function visibleEvents(
  events: SupabaseEventItem[],
  term: string,
  featuredIds: (string | number)[],
): SupabaseEventItem[] {
  const needle = term.trim();
  if (needle) return events.filter((event) => (event.title + event.category + event.place).includes(needle));
  return events.filter((event) => !featuredIds.includes(event.id));
}
