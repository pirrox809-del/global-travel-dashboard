/**
 * travel-guardian.ts — Travel Guardian core logic (100% device-side).
 *
 * No new external services, no API keys:
 *  - Country from GPS coordinates = local lookup only:
 *    `tz-lookup` (coords → IANA timezone) + `countries-and-timezones`
 *    (timezone → ISO country code). Both packages were already in the
 *    project. No network call; coordinates never leave the device.
 *  - Live country data (weather / safety / FX): the existing aggregated
 *    payload from `fetchCountryDetail` (Open-Meteo, US State Dept,
 *    Frankfurter/ECB) — reused as-is, no new endpoint.
 *  - Notifications: Web Notifications API via the Service Worker
 *    (`registration.showNotification`), plain `new Notification()` fallback.
 *
 * Everything lives in localStorage of THIS device. Nothing here runs
 * before the user pressed "Turn on & allow permissions" in the modal.
 */
'use client';

import tzlookup from 'tz-lookup';
import { getCountriesForTimezone, getCountryForTimezone } from 'countries-and-timezones';
import { fetchCountryDetail } from '@/lib/country-data';
import { translate, type Locale, type MessageKey } from '@/lib/i18n';
import type { AggregatedCountry } from '@/lib/types';

export const GUARDIAN_ENABLED_KEY = 'gtd-guardian-enabled';
export const GUARDIAN_LAST_COUNTRY_KEY = 'gtd-guardian-last-country';
export const GUARDIAN_LAST_COUNTRY_NAME_KEY = 'gtd-guardian-last-country-name';
export const GUARDIAN_COORDS_KEY = 'gtd-guardian-coords';

/** Sentinel for "unknown / ocean / no match" in the last-country slot. */
export const UNKNOWN_COUNTRY = '??';

export type GuardianState = {
  enabled: boolean;
  lastCountryCode: string | null;
  lastCountryName: string | null;
};

export type GuardianCoords = { lat: number; lon: number; accuracy: number | null; at: number };

const WATCH_OPTIONS: PositionOptions = {
  enableHighAccuracy: false,
  maximumAge: 60_000,
  timeout: 30_000,
};

/* ------------------------------------------------------------------ */
/* Storage (localStorage only — never sent anywhere)                   */
/* ------------------------------------------------------------------ */

export function readGuardianState(): GuardianState {
  try {
    const enabled = localStorage.getItem(GUARDIAN_ENABLED_KEY) === '1';
    const code = localStorage.getItem(GUARDIAN_LAST_COUNTRY_KEY);
    const name = localStorage.getItem(GUARDIAN_LAST_COUNTRY_NAME_KEY);
    return { enabled, lastCountryCode: code, lastCountryName: name };
  } catch {
    return { enabled: false, lastCountryCode: null, lastCountryName: null };
  }
}

export function writeGuardianEnabled(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(GUARDIAN_ENABLED_KEY, '1');
    else localStorage.removeItem(GUARDIAN_ENABLED_KEY);
  } catch {
    /* storage unavailable — feature stays off */
  }
}

export function writeLastCountry(code: string, name: string | null): void {
  try {
    localStorage.setItem(GUARDIAN_LAST_COUNTRY_KEY, code);
    if (name) localStorage.setItem(GUARDIAN_LAST_COUNTRY_NAME_KEY, name);
    else localStorage.removeItem(GUARDIAN_LAST_COUNTRY_NAME_KEY);
  } catch {
    /* ignore */
  }
}

export function writeLastCoords(c: GuardianCoords): void {
  try {
    localStorage.setItem(GUARDIAN_COORDS_KEY, JSON.stringify(c));
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/* Support + permissions                                               */
/* ------------------------------------------------------------------ */

export function isGuardianSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return 'geolocation' in navigator && 'Notification' in window;
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

/** Ask for notification permission. Returns the resulting permission. */
export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

/** One-shot position read; rejects with a tagged error (denied/unavailable). */
export function getCurrentPositionOnce(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('unsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      maximumAge: 60_000,
      timeout: 20_000,
    });
  });
}

export function watchPosition(
  onPosition: (pos: GeolocationPosition) => void,
  onError?: (err: GeolocationPositionError) => void,
): number | null {
  if (!('geolocation' in navigator)) return null;
  try {
    return navigator.geolocation.watchPosition(onPosition, onError, WATCH_OPTIONS);
  } catch {
    return null;
  }
}

export function clearWatch(id: number | null): void {
  if (id === null) return;
  try {
    navigator.geolocation.clearWatch(id);
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/* Coordinates → country (100% local, no network)                      */
/* ------------------------------------------------------------------ */

export type CountryLookup = { code: string; name: string | null; timezone: string } | null;

/**
 * Resolve GPS coordinates to a country code using ONLY bundled local data:
 * tz-lookup gives the IANA timezone for the point, then
 * countries-and-timezones maps timezone → country.
 *
 * Multi-country timezones (e.g. Europe/Rome → IT/SM/VA): the "main" country
 * of the zone wins. Tiny enclaves sharing a zone with a big neighbour may
 * therefore resolve to the neighbour — the accepted limitation of doing
 * this with zero external services.
 */
export function lookupCountry(lat: number, lon: number): CountryLookup {
  try {
    const tzName = tzlookup(lat, lon);
    if (!tzName) return null;
    const main = getCountryForTimezone(tzName);
    if (main) return { code: main.id, name: main.name ?? null, timezone: tzName };
    const all = getCountriesForTimezone(tzName);
    if (all && all.length > 0) return { code: all[0].id, name: all[0].name ?? null, timezone: tzName };
    return null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Live country data (existing sources only)                           */
/* ------------------------------------------------------------------ */

export type GuardianBrief = {
  code: string;
  name: string;
  flagEmoji: string | null;
  tempC: number | null;
  stormSoon: boolean;
  rainSoon: boolean;
  safetyLevel: number | null;
  safetyLabel: string | null;
  fxPerEur: number | null;
  fxCurrency: string | null;
  isEuro: boolean;
};

const STORM_CODES = new Set([95, 96, 99]);

export async function fetchGuardianBrief(code: string, locale: Locale): Promise<GuardianBrief | null> {
  let data: AggregatedCountry;
  try {
    data = await fetchCountryDetail(code, locale);
  } catch {
    return null;
  }
  const dyn = data.dynamic;
  const brief: GuardianBrief = {
    code,
    name: data.country.name,
    flagEmoji: data.country.flagEmoji,
    tempC: null,
    stormSoon: false,
    rainSoon: false,
    safetyLevel: null,
    safetyLabel: null,
    fxPerEur: null,
    fxCurrency: null,
    isEuro: false,
  };

  const w = dyn.weather;
  if (w && !('error' in w)) {
    brief.tempC = typeof w.temperature === 'number' ? w.temperature : null;
    const codes = w.daily?.weatherCode ?? [];
    const probs = w.daily?.precipitationProb ?? [];
    const soon = codes.slice(0, 2); // today + tomorrow
    brief.stormSoon = soon.some((c) => STORM_CODES.has(c));
    brief.rainSoon = probs.slice(0, 2).some((p) => typeof p === 'number' && p >= 60);
  }

  const adv = dyn.advisory;
  if (adv && adv.source === 'us-state-dept') {
    brief.safetyLevel = adv.level ?? null;
    brief.safetyLabel = adv.levelName ?? null;
  }

  const fx = dyn.exchange;
  if (fx && !('error' in fx)) {
    brief.fxPerEur = typeof fx.perEur === 'number' ? fx.perEur : null;
    brief.fxCurrency = fx.currency ?? null;
    brief.isEuro = fx.currency === 'EUR';
  }

  return brief;
}

/* ------------------------------------------------------------------ */
/* Notification text (localized with the app's own dictionaries)       */
/* ------------------------------------------------------------------ */

function gt(locale: Locale, key: MessageKey, params?: Record<string, string | number>): string {
  return translate(locale, key, params);
}

export function welcomeTitle(locale: Locale, countryName: string): string {
  return gt(locale, 'guardian.welcomeTitle', { country: countryName });
}

/** Multi-line body: weather alert (+temp), safety level, FX rate. */
export function buildWelcomeBody(locale: Locale, brief: GuardianBrief): string {
  const lines: string[] = [];
  if (brief.stormSoon) lines.push(gt(locale, 'guardian.notifStorms'));
  else if (brief.rainSoon) lines.push(gt(locale, 'guardian.notifRain'));
  else lines.push(gt(locale, 'guardian.notifCalm'));

  if (typeof brief.tempC === 'number') {
    lines.push(gt(locale, 'guardian.notifTemp', { temp: Math.round(brief.tempC) }));
  }
  if (brief.safetyLevel && brief.safetyLabel) {
    lines.push(gt(locale, 'guardian.notifSafety', { level: brief.safetyLevel, label: brief.safetyLabel }));
  }
  if (brief.isEuro) {
    lines.push(gt(locale, 'guardian.notifFxEuro'));
  } else if (brief.fxPerEur && brief.fxCurrency) {
    const rate = new Intl.NumberFormat(locale === 'en' ? 'en-US' : locale, {
      maximumFractionDigits: 2,
    }).format(brief.fxPerEur);
    lines.push(gt(locale, 'guardian.notifFx', { rate, currency: brief.fxCurrency }));
  }
  return lines.join('\n');
}

/**
 * Show a notification via the Service Worker registration when available
 * (required on Android/Chrome), else page-level `new Notification()`.
 * Never throws.
 */
export async function showGuardianNotification(opts: {
  title: string;
  body: string;
  url?: string;
  tag: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  const options: NotificationOptions = {
    body: opts.body,
    tag: opts.tag,
    icon: '/icon-192-v2.png',
    badge: '/badge-72.png',
    data: { url: opts.url ?? '/' },
    lang: document.documentElement.lang || undefined,
  };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(opts.title, options);
        return true;
      }
    }
    new Notification(opts.title, options);
    return true;
  } catch {
    try {
      new Notification(opts.title, options);
      return true;
    } catch {
      return false;
    }
  }
}

