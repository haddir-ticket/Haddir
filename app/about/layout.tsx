import type { Metadata } from "next";

import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "عن حاضر — منصة حجز تذاكر الفعاليات في السودان",
  description:
    "حاضر منصة سودانية لاكتشاف الفعاليات وحجز تذاكرها من التلفون: تذكرة QR، دفع بالتحويل البنكي، ومتابعة الحجز خطوة بخطوة.",
  path: "/about",
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
