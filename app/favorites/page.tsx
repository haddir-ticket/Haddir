import type { Metadata } from "next";

import { listEvents } from "@/lib/events";
import { pageMetadata } from "@/lib/seo";

import FavoritesView from "./FavoritesView";

export const metadata: Metadata = pageMetadata({
  title: "المفضلة — حاضر",
  description: "الفعاليات التي حفظتها في حاضر.",
  path: "/favorites",
  noindex: true,
});
export const dynamic = "force-dynamic";
export default async function FavoritesPage() {
  const events = await listEvents();
  return <FavoritesView events={events} />;
}
