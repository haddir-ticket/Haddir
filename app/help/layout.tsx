import type { Metadata } from "next";

import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "مركز المساعدة — الحجز والدفع في حاضر",
  description:
    "أجوبة سريعة: كيف تحجز تذكرة، كيف تدفع بالتحويل البنكي، معنى «في انتظار الموافقة»، ووين تلقى تذاكرك بعد التأكيد.",
  path: "/help",
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
