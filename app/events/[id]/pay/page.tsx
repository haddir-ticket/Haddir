import { mockEvents } from "@/data/mock-events";
import PayView from "./PayView";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
export default async function EventPaymentPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const eventId = Number(id);
  const event = mockEvents.find((item) => item.id === eventId);
  const rawCount = typeof sp.count === "string" ? Number(sp.count) : NaN;
  const count = Math.max(1, Math.min(5, rawCount || 1));
  const category = typeof sp.category === "string" && sp.category ? sp.category : "—";
  const total = Math.max(0, (typeof sp.total === "string" ? Number(sp.total) : 0) || 0);
  return <PayView event={event} eventId={eventId} count={count} category={category} total={total} />;
}
