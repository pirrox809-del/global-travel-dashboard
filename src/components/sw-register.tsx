'use client';

import { useEffect } from 'react';

/**
 * Registers the Service Worker (public/sw.js) once, on first load.
 * Renders nothing — safe to mount anywhere in the tree. If Service Workers
 * are unavailable (e.g. non-HTTPS context, browser support, private mode),
 * it silently does nothing and the app keeps working exactly as before.
 */
export function SwRegister() {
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
