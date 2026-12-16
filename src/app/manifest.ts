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
    // True edge-to-edge on Android Chrome: the app draws behind the
    // status/navigation bars (transparent bars, no navy bands). Browsers
    // without support fall back to "standalone" above.
    // Cast: the bundled Next.js manifest types predate the edge-to-edge
    // display mode, but browsers read it from the JSON as-is.
    display_override: ["edge-to-edge", "standalone"] as MetadataRoute.Manifest["display_override"],
    orientation: "portrait",
    background_color: "#0a1626",
    // Single value (manifest has no media queries): dark page background
    // so the status/navigation bar never shows a white band on Android
    // Chrome / Xiaomi, where theme_color: transparent is ignored. The
    // <meta name="theme-color"> in layout.tsx (+ sw-register.tsx after
    // hydration) handles light/dark precisely in the browser tab.
    theme_color: "#1b2333",
    icons: [
      { src: "/icon-192-v2.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512-v2.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/apple-touch-icon-v2.png", sizes: "180x180", type: "image/png", purpose: "any" },
    ],
  };
}
