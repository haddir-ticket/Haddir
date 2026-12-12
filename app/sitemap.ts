import type { MetadataRoute } from "next";

import { listEventSitemapEntries } from "@/lib/events";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://haddir.net").replace(/\/+$/, "");

/**
 * When the fixed pages' copy last changed. A sitemap that stamps every URL with
 * "now" on each request teaches Google to ignore the field, so these carry the
 * date the text was actually written.
 */
const PAGE_UPDATED = new Date("2026-12-12T00:00:00+02:00");

/**
 * The site itself, the public pages that carry content, and every event.
 *
 * Events are read through the same client the site uses, so an event that is
 * live on the site is in the sitemap and an event that is gone is out of it. If
 * the read fails the sitemap still returns the fixed pages rather than
 * throwing, because a broken sitemap tells Google the whole site is gone.
 */
export const dynamic = "force-dynamic";

/**
 * A date the sitemap can actually print. One unparsable value used to take the
 * whole route down with "Invalid time value", which is worse than a missing
 * date: the sitemap answers 500 and Google reads that as the site being gone.
 */
function validDate(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return date;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fixed: MetadataRoute.Sitemap = [
    { url: SITE, changeFrequency: "daily", priority: 1 },
    { url: SITE + "/about", lastModified: PAGE_UPDATED, changeFrequency: "monthly", priority: 0.4 },
    { url: SITE + "/help", lastModified: PAGE_UPDATED, changeFrequency: "monthly", priority: 0.3 },
    { url: SITE + "/terms", lastModified: PAGE_UPDATED, changeFrequency: "yearly", priority: 0.2 },
    { url: SITE + "/privacy", lastModified: PAGE_UPDATED, changeFrequency: "yearly", priority: 0.2 },
  ];

  try {
    const events = await listEventSitemapEntries();
    const pages: MetadataRoute.Sitemap = events.map((event) => ({
      url: SITE + "/events/" + event.id,
      lastModified: validDate(event.createdAt),
      changeFrequency: "daily",
      priority: 0.9,
    }));
    // The home page lists the events, so it is as fresh as the newest of them.
    const newest = events.reduce<string | null>((latest, event) => {
      if (!event.createdAt) return latest;
      return !latest || event.createdAt > latest ? event.createdAt : latest;
    }, null);
    fixed[0] = { ...fixed[0], lastModified: validDate(newest) ?? PAGE_UPDATED };
    return [...fixed, ...pages];
  } catch {
    fixed[0] = { ...fixed[0], lastModified: PAGE_UPDATED };
    return fixed;
  }
}
