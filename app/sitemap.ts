import type { MetadataRoute } from "next";

import { listEvents } from "@/lib/events";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://haddir.net";

/**
 * The site itself, the public pages that carry content, and every event.
 *
 * `listEvents()` reads through the same client the site uses, so an event that
 * is live on the site is in the sitemap and an event that is gone is out of it.
 * If the read fails the sitemap still returns the fixed pages rather than
 * throwing, because a broken sitemap tells Google the whole site is gone.
 */
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fixed: MetadataRoute.Sitemap = [
    { url: SITE + "/", changeFrequency: "daily", priority: 1 },
    { url: SITE + "/about", changeFrequency: "monthly", priority: 0.4 },
    { url: SITE + "/help", changeFrequency: "monthly", priority: 0.3 },
    { url: SITE + "/terms", changeFrequency: "yearly", priority: 0.2 },
    { url: SITE + "/privacy", changeFrequency: "yearly", priority: 0.2 },
  ];

  try {
    const events = await listEvents();
    const pages: MetadataRoute.Sitemap = events.map((event) => ({
      url: SITE + "/events/" + event.id,
      changeFrequency: "daily",
      priority: 0.9,
    }));
    return [...fixed, ...pages];
  } catch {
    return fixed;
  }
}
