import type { Metadata, Viewport } from "next";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "./globals.css";
import AppShell from "@/components/AppShell";
import AuthSessionProvider from "@/components/AuthSessionProvider";
import { buildId } from "@/lib/build-id";

/**
 * The defaults every page inherits. `alternates.canonical` is deliberately not
 * set here: a canonical declared at the root is inherited by every route that
 * does not override it, which told Google that /about, /help, /terms and
 * /privacy were duplicates of the home page. Each page now declares its own.
 */
export const metadata: Metadata = {
  title: {
    default: "حاضر — تذاكر فعاليات السودان",
    template: "%s | حاضر",
  },
  description: "منصة حجز تذاكر الفعاليات في السودان، الأولى من نوعها. احجز تذكرتك من تلفونك في دقايق.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://haddir.net"),
  openGraph: {
    type: "website",
    siteName: "حاضر",
    locale: "ar_SD",
    title: "حاضر — تذاكر فعاليات السودان",
    description: "منصة حجز تذاكر الفعاليات في السودان، الأولى من نوعها. احجز تذكرتك من تلفونك في دقايق.",
    images: [{ url: "/og/haddir-og.png", width: 1200, height: 630, alt: "حاضر — تذاكر فعاليات السودان" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "حاضر — تذاكر فعاليات السودان",
    description: "منصة حجز تذاكر الفعاليات في السودان، الأولى من نوعها. احجز تذكرتك من تلفونك في دقايق.",
    images: ["/og/haddir-og.png"],
  },
  robots: { index: true, follow: true },
  applicationName: "حاضر",
  icons: {
    icon: [{ url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#DEE0ED" },
    { media: "(prefers-color-scheme: dark)", color: "#252943" },
  ],
};

/**
 * These tags are written straight into the head rather than through the metadata
 * API. This route streams, so metadata resolves after the head has been flushed
 * and lands at the top of the body, where Chrome does not look for the manifest.
 * A manifest link outside the head means no manifest, which means no install.
 */
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" sizes="180x180" type="image/png" />
        <meta name="haddir-build" content={buildId()} />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="حاضر" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      </head>
      <body><AuthSessionProvider><AppShell>{children}</AppShell></AuthSessionProvider></body>
    </html>
  );
}
