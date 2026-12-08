import type { Metadata } from "next";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "./globals.css";
import AppShell from "@/components/AppShell";

export const HADDIR_PRINT_LOGO_PATH = "/logo/haddir-logo-print.png";

export const metadata: Metadata = {
  title: "حاضر — اكتشف فعاليات السودان",
  description: "حاضر... خليك حاضر",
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
  return <html lang="ar" dir="rtl"><head><meta name="theme-color" content="#DEE0ED" media="(prefers-color-scheme: light)" /><meta name="theme-color" content="#252943" media="(prefers-color-scheme: dark)" /></head><body><AppShell>{children}</AppShell></body></html>;
}
