import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listEvents } from "@/lib/events";
import EventDetailView from "./EventDetailView";
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const events = await listEvents();
  const event = events.find((item) => item.id === id);
  if (!event) return { title: "الفعالية غير موجودة" };
  const summary = [event.date, event.time, event.place].filter(Boolean).join(" · ");
  const image = event.image && event.image.startsWith("http") ? event.image : undefined;
  return {
    title: event.title,
    description: summary,
    openGraph: {
      title: event.title,
      description: summary,
      type: "article",
      images: image ? [{ url: image }] : undefined,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: event.title,
      description: summary,
      images: image ? [image] : undefined,
    },
  };
}
export default async function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const events = await listEvents();
  const index = events.findIndex((item) => item.id === id);
  if (index < 0) notFound();
  return <EventDetailView event={events[index]} number={index + 1} />;
}
