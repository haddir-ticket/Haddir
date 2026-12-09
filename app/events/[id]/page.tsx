import { notFound } from "next/navigation";
import { listEvents } from "@/lib/events";
import EventDetailView from "./EventDetailView";
export const dynamic = "force-dynamic";
export default async function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const events = await listEvents();
  const index = events.findIndex((item) => item.id === id);
  if (index < 0) notFound();
  return <EventDetailView event={events[index]} number={index + 1} />;
}
