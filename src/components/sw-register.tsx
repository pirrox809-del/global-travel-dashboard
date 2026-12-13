'use client';

import { useEffect } from 'react';

/** Page backgrounds per in-app theme — mirrors --background in globals.css. */
const THEME_BG = { light: '#fbfaf6', dark: '#1b2333' } as const;

/**
 * Keeps <meta name="theme-color"> in sync with the IN-APP theme (the .dark
 * class on <html>, owned by next-themes), not the OS color scheme. The
 * static media-matched metas in layout.tsx follow prefers-color-scheme, so
 * on a light-OS phone running the dark app theme the status bar stayed
 * cream/white over the navy page. Chrome Android tints the toolbar/status
 * area from this meta, so setting it from the app theme makes the bar blend
 * into the page in both themes. The installed PWA's bars themselves are
 * governed by the manifest (edge-to-edge + transparent) — see manifest.ts.
 */
function syncThemeColorMeta() {
  const dark = document.documentElement.classList.contains('dark');
  const color = dark ? THEME_BG.dark : THEME_BG.light;
  document
    .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"], meta[name="theme_color"]')
    .forEach((m) => {
      m.content = color;
      m.removeAttribute('media');
    });
  if (!document.querySelector('meta[name="theme-color"]')) {
    const m = document.createElement('meta');
    m.name = 'theme-color';
    m.content = color;
    document.head.appendChild(m);
  }
}

/**
 * Registers the Service Worker (public/sw.js) once, on first load.
 * Renders nothing — safe to mount anywhere in the tree. If Service Workers
 * are unavailable (e.g. non-HTTPS context, browser support, private mode),
 * it silently does nothing and the app keeps working exactly as before.
 */
export function SwRegister() {
  // Theme-color sync: run once + whenever next-themes toggles .dark.
  useEffect(() => {
    syncThemeColorMeta();
    const observer = new MutationObserver(syncThemeColorMeta);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    const register = () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        /* SW unavailable — app still works without it */
      });
    };

    if (document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register, { once: true });
    }
    return () => window.removeEventListener('load', register);
  }, []);

  return null;
}
