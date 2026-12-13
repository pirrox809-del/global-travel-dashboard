import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Providers } from "@/app/providers";
import { SwRegister } from "@/components/sw-register";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://global-travel-dashboard.vercel.app";

/**
 * Viewport — `viewportFit: "cover"` lets the installed PWA draw edge-to-edge
 * behind the status/navigation bars (required by Android's edge-to-edge
 * display mode; without it the page is inset between two solid bars).
 * Interactive content keeps clear of the bars via the safe-area utilities
 * in globals.css (`.pt-safe`, `.pb-safe`, `.fab-safe`, …), which resolve to
 * 0 on desktop/browser tabs. `themeColor` mirrors the two color schemes
 * (light cream / dark navy) for the browser chrome. The installed PWA's
 * bars become transparent via the manifest's edge-to-edge mode; the page
 * background painted on <html> (globals.css) shows through behind them.
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Transparent in BOTH schemes: an opaque media-matched color paints a
  // solid status bar (e.g. cream when the OS is light but the in-app
  // theme is dark — a mismatched white band over the navy page).
  // Transparent lets the page background (--background on <html>) show
  // through; `color-scheme` in globals.css keeps bar icons legible.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "transparent" },
    { media: "(prefers-color-scheme: dark)", color: "transparent" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Global Travel Dashboard — 250 countries, one view",
  description:
    "Live weather, exchange rates, travel advisories, earthquakes and AI-written travel briefs for 250 countries — all in one dashboard.",
  keywords: [
    "travel", "dashboard", "countries", "weather", "exchange rates",
    "travel advisory", "3d globe", "ai travel", "world data",
  ],
  authors: [{ name: "Global Travel Dashboard" }],
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    shortcut: "/icon-192.png",
  },
  appleWebApp: {
    capable: true,
    // Content extends under the status bar (with viewport-fit=cover);
    // safe-area padding keeps the intro controls clear of the clock/battery.
    statusBarStyle: "black-translucent",
    title: "Global Travel Dashboard",
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "Global Travel Dashboard",
    title: "Global Travel Dashboard — 250 countries, one view",
    description:
      "Live weather, exchange rates, travel advisories and AI-written travel briefs for 250 countries.",
    images: [
      {
        url: "/og-image.png",
        width: 1440,
        height: 720,
        alt: "Global Travel Dashboard — 250 countries, live data, AI powered",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Global Travel Dashboard — 250 countries, one view",
    description:
      "Live weather, exchange rates, travel advisories and AI-written travel briefs for 250 countries.",
    images: ["/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        <Providers>
          <div className="dashboard-bg min-h-dvh">
            {children}
          </div>
        </Providers>
        <SwRegister />
        <Toaster />
      </body>
    </html>
  );
}
