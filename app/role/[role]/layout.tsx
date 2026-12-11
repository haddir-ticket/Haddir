import type { Metadata } from "next";

import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "لوحة الأدوار — حاضر",
  description: "لوحة تشغيل الأدوار في حاضر.",
  path: "/role",
  noindex: true,
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
