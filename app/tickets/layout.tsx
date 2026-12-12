import type { Metadata } from "next";

import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "تذاكري — حاضر",
  description: "تذاكرك المحجوزة في حاضر.",
  path: "/tickets",
  noindex: true,
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
