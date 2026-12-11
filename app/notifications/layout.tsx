import type { Metadata } from "next";

import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "الإشعارات — حاضر",
  description: "إشعارات حسابك في حاضر.",
  path: "/notifications",
  noindex: true,
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
