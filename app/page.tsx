import HaddirHome from "@/components/HaddirHome";
import { listEvents } from "@/lib/events";
export const dynamic = "force-dynamic";
export default async function Page() {
  const events = await listEvents();
  return <HaddirHome events={events} />;
}
