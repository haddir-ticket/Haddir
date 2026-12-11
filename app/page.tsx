import type { Metadata } from "next";

import HaddirHome from "@/components/HaddirHome";
import JsonLd from "@/components/JsonLd";
import { listEvents } from "@/lib/events";
import { organizationJsonLd, pageMetadata, websiteJsonLd } from "@/lib/seo";

export const dynamic = "force-dynamic";

/**
 * The home page is the one a "تذاكر فعاليات السودان" search should land on, so
 * it carries the words people use rather than the slogan alone, and it declares
 * itself as the site and the organisation behind it.
 */
export const metadata: Metadata = pageMetadata({
  title: "حاضر — تذاكر فعاليات السودان | احجز تذكرتك أونلاين",
  description:
    "احجز تذاكر فعاليات السودان: أفلام وحفلات ومؤتمرات وورش في الخرطوم وبقية المدن. أسعار واضحة، دفع بالتحويل البنكي، وتذكرة QR على تلفونك.",
  path: "/",
});

export default async function Page() {
  const events = await listEvents();
  return (
    <>
      <JsonLd data={websiteJsonLd()} />
      <JsonLd data={organizationJsonLd()} />
      <HaddirHome events={events} />
    </>
  );
}
