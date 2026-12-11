import type { Metadata } from "next";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "./globals.css";
import AppShell from "@/components/AppShell";
import AuthSessionProvider from "@/components/AuthSessionProvider";
import { buildId } from "@/lib/build-id";

export const metadata: Metadata = {
  title: "حاضر — اكتشف فعاليات السودان",
  description: "منصة حجز تذاكر الفعاليات في السودان، الأولى من نوعها. احجز تذكرتك من تلفونك في دقايق.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://haddir.net"),
  openGraph: {
    type: "website",
    siteName: "حاضر",
    locale: "ar_SD",
    title: "حاضر — اكتشف فعاليات السودان",
    description: "منصة حجز تذاكر الفعاليات في السودان، الأولى من نوعها. احجز تذكرتك من تلفونك في دقايق.",
    images: [{ url: "/logo/haddir-logo-light.png", width: 1200, height: 270, alt: "حاضر" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "حاضر — اكتشف فعاليات السودان",
    description: "منصة حجز تذاكر الفعاليات في السودان، الأولى من نوعها. احجز تذكرتك من تلفونك في دقايق.",
    images: ["/logo/haddir-logo-light.png"],
  },
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  manifest: "/manifest.webmanifest",
  applicationName: "حاضر",
  appleWebApp: {
    capable: true,
    title: "حاضر",
    statusBarStyle: "default",
  },
  icons: {
    icon: [{ url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="ar" dir="rtl"><head><meta name="haddir-build" content={buildId()} /><meta name="theme-color" content="#DEE0ED" media="(prefers-color-scheme: light)" /><meta name="theme-color" content="#252943" media="(prefers-color-scheme: dark)" /></head><body><AuthSessionProvider><AppShell>{children}</AppShell></AuthSessionProvider></body></html>;
}
