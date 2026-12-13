import type { MetadataRoute } from "next";

/** PWA manifest — served at /manifest.webmanifest (linked from layout.tsx). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Global Travel Dashboard",
    short_name: "Travel Dashboard",
    description:
      "Live weather, exchange rates, travel advisories, earthquakes and AI-written travel briefs for 250 countries — all in one dashboard.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0a1626",
    theme_color: "#0a1626",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png", purpose: "any" },
    ],
  };
}
