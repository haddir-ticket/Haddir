import type { Metadata } from "next";

import { getEvent } from "@/lib/events";
import { pageMetadata } from "@/lib/seo";

import PayView from "./PayView";

export const metadata: Metadata = pageMetadata({
  title: "إتمام الحجز — حاضر",
  description: "خطوة الدفع وإرفاق الإيصال.",
  path: "/events",
  noindex: true,
});

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function EventPaymentPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const event = await getEvent(id);
  const tierId = typeof sp.tierId === "string" ? sp.tierId : "";
  const rawCount = typeof sp.count === "string" ? Number(sp.count) : NaN;
  const validCount = Number.isInteger(rawCount) && rawCount >= 1 && rawCount <= 5;
  const tier = event?.ticketTiers.find((item) => item.id === tierId);

  if (!event || !tier || !validCount) {
    return <PayView event={undefined} eventId={id} tierId={tierId} count={1} category="—" total={0} />;
  }

  const count = rawCount;
  const category = tier.name;
  const total = tier.price * count;

  return <PayView event={event} eventId={id} tierId={tierId} count={count} category={category} total={total} />;
}
