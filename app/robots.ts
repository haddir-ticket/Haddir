import type { MetadataRoute } from "next";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://haddir.net";

/**
 * Everything a visitor may land on from a search result is crawlable; every
 * screen behind a sign-in, a role or a ticket token is not. Those screens also
 * carry their own `noindex`, because a robots.txt line only asks a crawler not
 * to fetch a URL, and a link to one can still be indexed.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/role/", "/t/", "/tickets", "/favorites", "/notifications", "/settings", "/api/"],
      },
    ],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
