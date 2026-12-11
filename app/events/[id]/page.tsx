import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listEvents } from "@/lib/events";
import JsonLd from "@/components/JsonLd";
import { eventJsonLd } from "@/lib/seo";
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
  const image = event.image && event.image.startsWith("http") ? event.image : undefined;
  const canonical = SITE + "/events/" + event.id;
  return {
    // The layout template appends " | حاضر".
    title: `${event.title} في ${event.city} — تذاكر وأسعار`,
    description,
    alternates: { canonical },
    openGraph: {
      title: `${event.title} في ${event.city} — تذاكر وأسعار | حاضر`,
      description,
      type: "article",
      url: canonical,
      siteName: "حاضر",
      locale: "ar_SD",
      images: image
        ? [{ url: image, alt: event.title }]
        : [{ url: "/logo/haddir-logo-light.png", width: 1200, height: 270, alt: "حاضر" }],
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: `${event.title} في ${event.city} — تذاكر وأسعار | حاضر`,
      description,
      images: image ? [image] : ["/logo/haddir-logo-light.png"],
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
