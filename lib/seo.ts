import type { Metadata } from "next";

/**
 * One place for what a crawler and a social card read.
 *
 * Everything here is derived from what the page actually shows: the canonical
 * URL is built from the same origin the site is served on, and the event
 * structured data comes from the event row itself, so a price or a date in the
 * markup is the price or date on the page.
 */

export const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://haddir.net").replace(/\/+$/, "");
export const SITE_NAME = "حاضر";
export const SITE_NAME_EN = "Haddir";

/** Khartoum keeps UTC+2 all year; there is no daylight saving to track. */
const TZ_OFFSET = "+02:00";

/** The site's own social card: 1200x630, drawn from the logo, 32 KB. */
export const OG_IMAGE = {
  url: "/og/haddir-og.png",
  width: 1200,
  height: 630,
  alt: "حاضر — تذاكر فعاليات السودان",
};

/** Absolute URL for a path. The home page is `/`, and it keeps its slash. */
export function canonicalUrl(path: string): string {
  if (!path || path === "/") return SITE + "/";
  return SITE + (path.startsWith("/") ? path : "/" + path);
}

/**
 * Metadata for a page that is not an event.
 *
 * The title is absolute because it already carries the brand: a title template
 * on top of it would print "… | حاضر" twice. `noindex` is for screens behind a
 * sign-in or a token, which have nothing a search result should show.
 */
export function pageMetadata(options: {
  title: string;
  description: string;
  path: string;
  noindex?: boolean;
}): Metadata {
  const url = canonicalUrl(options.path);
  if (options.noindex) {
    return {
      title: { absolute: options.title },
      description: options.description,
      robots: { index: false, follow: false },
    };
  }
  return {
    title: { absolute: options.title },
    description: options.description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      url,
      siteName: SITE_NAME,
      locale: "ar_SD",
      title: options.title,
      description: options.description,
      images: [OG_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: options.title,
      description: options.description,
      images: [OG_IMAGE.url],
    },
  };
}

/** The site itself: its name, its language and the organisation behind it. */
export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    alternateName: SITE_NAME_EN,
    url: canonicalUrl("/"),
    inLanguage: "ar",
    publisher: { "@type": "Organization", name: SITE_NAME, url: canonicalUrl("/") },
  };
}

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    alternateName: SITE_NAME_EN,
    url: canonicalUrl("/"),
    logo: {
      "@type": "ImageObject",
      url: SITE + "/icons/icon-512.png",
      width: 512,
      height: 512,
    },
    sameAs: [
      "https://www.facebook.com/haddir.ticket",
      "https://www.tiktok.com/@haddir.ticket",
    ],
  };
}

/**
 * The picture a card should carry for an event, or null when the event has
 * none worth showing. Two live events store the site icon in their image
 * column; a 512px app icon is not a social card, so those fall back to the
 * site card instead of previewing as a square logo.
 */
export function eventImageUrl(image: string | undefined): string | null {
  if (!image || !/^https?:\/\//.test(image)) return null;
  if (/\/(icons|logo)\//.test(image)) return null;
  return image;
}

/** The fields of an event that the structured data reads. */
export type SeoEvent = {
  id: string | number;
  title: string;
  about?: string;
  city: string;
  venue: string;
  startDate: string;
  startTime?: string;
  endDate?: string;
  endTime?: string;
  image?: string;
  mapUrl?: string;
  ticketTiers: { name: string; price: number; remaining?: number }[];
};

function atTime(date: string, time: string | undefined, fallback: string): string {
  const clock = (time || fallback).slice(0, 5);
  return `${date}T${clock}:00${TZ_OFFSET}`;
}

/**
 * Event markup, so a result can carry the date, the place and the price.
 *
 * Every offer is one ticket tier, and its availability is the tier's real
 * remaining stock, so a sold-out tier is not advertised as on sale.
 */
export function eventJsonLd(event: SeoEvent) {
  const url = canonicalUrl(`/events/${event.id}`);
  const image = eventImageUrl(event.image) ?? SITE + OG_IMAGE.url;
  const tiers = event.ticketTiers.filter((tier) => Number.isFinite(Number(tier.price)));
  const cheapest = tiers.length ? Math.min(...tiers.map((tier) => Number(tier.price))) : null;
  const description =
    (event.about || "").trim() ||
    `${event.title} في ${event.city} — ${event.venue}. تذاكر وأسعار على حاضر.`;

  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description,
    startDate: atTime(event.startDate, event.startTime, "00:00"),
    endDate: event.endDate ? atTime(event.endDate, event.endTime, "23:59") : undefined,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    image: [image],
    url,
    location: {
      "@type": "Place",
      name: event.venue || event.city,
      address: {
        "@type": "PostalAddress",
        addressLocality: event.city,
        addressCountry: "SD",
      },
      ...(event.mapUrl ? { hasMap: event.mapUrl } : {}),
    },
    organizer: { "@type": "Organization", name: SITE_NAME, url: canonicalUrl("/") },
    ...(cheapest === 0 ? { isAccessibleForFree: true } : {}),
    offers: tiers.length
      ? tiers.map((tier) => ({
          "@type": "Offer",
          name: tier.name,
          price: Math.max(0, Number(tier.price)),
          priceCurrency: "SDG",
          availability: tier.remaining === 0 ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
          url,
        }))
      : undefined,
  };
}
