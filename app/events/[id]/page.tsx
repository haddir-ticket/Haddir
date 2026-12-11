import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listEvents } from "@/lib/events";
import JsonLd from "@/components/JsonLd";
import { eventImageUrl, eventJsonLd, OG_IMAGE } from "@/lib/seo";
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
  // Throwing here, before the body starts streaming, is what makes a missing
  // event answer a real 404. Called later, the head is already flushed and the
  // page goes out as a 200 that looks empty, which is the soft 404 Google
  // reported.
  if (!event) notFound();
  const price = priceLabel(fromPrice(event));
  const description = [
    `${event.title} في ${event.city}`,
    [event.date, event.time].filter(Boolean).join("، "),
    event.venue,
    price,
    "احجز تذكرتك أونلاين من حاضر.",
  ]
    .filter(Boolean)
    .join(". ");
  const image = eventImageUrl(event.image);
  const canonical = SITE + "/events/" + event.id;
  const shareTitle = `${event.title} في ${event.city} — تذاكر وأسعار`;
  // The event's own picture is the card. When an event has none, the site card
  // stands in, because a card with no image collapses to a text link.
  const shareImage = image
    ? [{ url: image, alt: event.title }]
    : [{ url: OG_IMAGE.url, width: OG_IMAGE.width, height: OG_IMAGE.height, alt: OG_IMAGE.alt }];
  return {
    // The layout template appends " | حاضر".
    title: shareTitle,
    description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      title: shareTitle,
      description,
      url: canonical,
      siteName: "حاضر",
      locale: "ar_SD",
      images: shareImage,
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description,
      images: shareImage.map((item) => item.url),
    },
  };
}

export default async function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const events = await listEvents();
  const index = events.findIndex((item) => item.id === id);
  if (index < 0) notFound();
  const event = events[index];

  return (
    <>
      <JsonLd data={eventJsonLd(event)} />
      <EventDetailView event={event} number={index + 1} />
    </>
  );
}
