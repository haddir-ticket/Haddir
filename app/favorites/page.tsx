import { listEvents } from "@/lib/events";
import FavoritesView from "./FavoritesView";
export const dynamic = "force-dynamic";
export default async function FavoritesPage() {
  const events = await listEvents();
  return <FavoritesView events={events} />;
}
