import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listEvents } from "@/lib/events";
import EventDetailView from "./EventDetailView";
export const dynamic = "force-dynamic";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://haddir.net";

/** The cheapest ticket, which is the price a preview should show. */
function fromPrice(event: { ticketTiers: { price: number }[] }): number | null {
  const prices = event.ticketTiers.map((tier) => Number(tier.price)).filter((value) => Number.isFinite(value));
  if (!prices.length) return null;
  return Math.min(...prices);
}

function priceLabel(amount: number | null): string {
  if (amount === null) return "";
  if (amount <= 0) return "الدخول مجاني";
  return "من " + amount.toLocaleString("en-US") + " ج.س";
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const events = await listEvents();
  const event = events.find((item) => item.id === id);
  if (!event) return { title: "الفعالية غير موجودة", robots: { index: false, follow: false } };
  const summary = [event.date, event.time, event.place].filter(Boolean).join(" · ");
  const price = priceLabel(fromPrice(event));
  const description = [event.title, summary, price].filter(Boolean).join(" — ");
  const image = event.image && event.image.startsWith("http") ? event.image : undefined;
  const canonical = SITE + "/events/" + event.id;
  return {
    title: event.title,
    description,
    alternates: { canonical },
    openGraph: {
      title: event.title,
      description,
      type: "article",
      url: canonical,
      siteName: "حاضر",
      locale: "ar_SD",
      images: image ? [{ url: image, alt: event.title }] : [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: "حاضر" }],
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: event.title,
      description,
      images: image ? [image] : ["/icons/icon-512.png"],
    },
  };
}

export default async function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const events = await listEvents();
  const index = events.findIndex((item) => item.id === id);
  if (index < 0) notFound();
  const event = events[index];
  const price = fromPrice(event);

  // Structured data, so a result can carry the date, the place and the price.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: event.about || [event.date, event.place].filter(Boolean).join(" · "),
    startDate: event.startDate ? `${event.startDate}T${(event.startTime || "00:00").slice(0, 5)}:00+02:00` : undefined,
    endDate: event.endDate ? `${event.endDate}T${(event.endTime || "23:59").slice(0, 5)}:00+02:00` : undefined,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    image: event.image && event.image.startsWith("http") ? [event.image] : [SITE + "/icons/icon-512.png"],
    url: SITE + "/events/" + event.id,
    location: {
      "@type": "Place",
      name: event.venue || event.place,
      address: { "@type": "PostalAddress", addressLocality: event.city, addressCountry: "SD" },
    },
    organizer: { "@type": "Organization", name: "حاضر", url: SITE },
    offers: price === null ? undefined : {
      "@type": "Offer",
      price: Math.max(0, price),
      priceCurrency: "SDG",
      availability: "https://schema.org/InStock",
      url: SITE + "/events/" + event.id,
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        // The values come from the event row, and the payload is serialised by
        // React, which escapes the closing tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <EventDetailView event={event} number={index + 1} />
    </>
  );
}
