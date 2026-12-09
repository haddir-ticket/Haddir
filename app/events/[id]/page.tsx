import { notFound } from "next/navigation";
import { mockEvents } from "@/data/mock-events";
import EventDetailView from "./EventDetailView";
export const dynamic = "force-dynamic";
export default async function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = mockEvents.find((item) => item.id === Number(id));
  if (!event) notFound();
  return <EventDetailView event={event} />;
}
