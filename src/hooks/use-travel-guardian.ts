'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '@/components/language-provider';
import { translate, type MessageKey } from '@/lib/i18n';
import {
  UNKNOWN_COUNTRY,
  buildWelcomeBody,
  clearWatch,
  fetchGuardianBrief,
  getCurrentPositionOnce,
  isGuardianSupported,
  lookupCountry,
  readGuardianState,
  requestNotificationPermission,
  showGuardianNotification,
  watchPosition,
  welcomeTitle,
  writeGuardianEnabled,
  writeLastCountry,
  writeLastCoords,
} from '@/lib/travel-guardian';

export type GuardianStatus = 'idle' | 'checking' | 'watching' | 'error';

export type GuardianController = {
  supported: boolean;
  enabled: boolean;
  checking: boolean;
  status: GuardianStatus;
  errorKey: MessageKey | null;
  currentCountry: { code: string; name: string } | null;
  lastCountryName: string | null;
  activate: () => Promise<boolean>;
  disable: () => void;
  checkNow: () => Promise<void>;
  sendTest: () => Promise<void>;
};

/** ~1 check per minute while the tab is open/visible. */
const RECHECK_MS = 60_000;

/**
 * Travel Guardian state machine.
 * - Nothing runs until the user pressed "Turn on & allow permissions" and
 *   both browser permissions (notifications + GPS) are granted.
 * - Activation / first fix only SAVES the baseline country (no welcome
 *   spam); the welcome notification fires only when a LATER check
 *   resolves to a DIFFERENT country than the saved one.
 * - While enabled and the tab is open (and visible): watchPosition + a
 *   periodic one-shot read. Everything stays on this device.
 */
export function useTravelGuardian(): GuardianController {
  const { locale } = useLanguage();
  const initial = typeof window === 'undefined' ? { enabled: false, lastCountryName: null } : readGuardianState();
  const [supported] = useState<boolean>(() => isGuardianSupported());
  const [enabled, setEnabled] = useState<boolean>(initial.enabled);
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState<GuardianStatus>('idle');
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [currentCountry, setCurrentCountry] = useState<{ code: string; name: string } | null>(null);
  const [lastCountryName, setLastCountryName] = useState<string | null>(initial.lastCountryName);

  const watchIdRef = useRef<number | null>(null);
  const busyRef = useRef(false);
  const localeRef = useRef(locale);
  localeRef.current = locale;

  const evaluate = useCallback(async (pos: GeolocationPosition) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const { latitude: lat, longitude: lon, accuracy } = pos.coords;
      writeLastCoords({ lat, lon, accuracy: accuracy ?? null, at: Date.now() });
      const found = lookupCountry(lat, lon);
      setCurrentCountry(found ? { code: found.code, name: found.name ?? found.code } : null);
      if (!found) {
        writeLastCountry(UNKNOWN_COUNTRY, null);
        return;
      }
      const prevCode = readGuardianState().lastCountryCode;
      if (found.code === prevCode) return; // same country — nothing to do
      const isBaseline = !prevCode || prevCode === UNKNOWN_COUNTRY;
      writeLastCountry(found.code, found.name);
      setLastCountryName(found.name);
      if (isBaseline) return; // first fix: remember only, stay silent
      const loc = localeRef.current;
      const brief = await fetchGuardianBrief(found.code, loc);
      await showGuardianNotification({
        title: welcomeTitle(loc, brief?.name ?? found.name ?? found.code),
        body: brief ? buildWelcomeBody(loc, brief) : '',
        url: `/?c=${found.code}`,
        tag: `gtd-guardian-${found.code}`,
      });
    } finally {
      busyRef.current = false;
    }
  }, []);

  const activate = useCallback(async (): Promise<boolean> => {
    setErrorKey(null);
    if (!isGuardianSupported()) {
      setErrorKey('guardian.errUnsupported');
      setStatus('error');
      return false;
    }
    const perm = await requestNotificationPermission();
    if (perm !== 'granted') {
      setErrorKey(perm === 'unsupported' ? 'guardian.errUnsupported' : 'guardian.errNotifDenied');
      setStatus('error');
      return false;
    }
    let pos: GeolocationPosition;
    try {
      pos = await getCurrentPositionOnce();
    } catch (err) {
      const code = (err as GeolocationPositionError)?.code;
      setErrorKey(code === 1 ? 'guardian.errGeoDenied' : 'guardian.errGeoUnavailable');
      setStatus('error');
      return false;
    }
    writeGuardianEnabled(true);
    setEnabled(true);
    const found = lookupCountry(pos.coords.latitude, pos.coords.longitude);
    if (found) {
      writeLastCountry(found.code, found.name);
      setLastCountryName(found.name);
      setCurrentCountry({ code: found.code, name: found.name ?? found.code });
    } else {
      writeLastCountry(UNKNOWN_COUNTRY, null);
    }
    writeLastCoords({
      lat: pos.coords.latitude,
      lon: pos.coords.longitude,
      accuracy: pos.coords.accuracy ?? null,
      at: Date.now(),
    });
    setStatus('watching');
    const loc = localeRef.current;
    const countryName = found?.name ?? found?.code ?? '';
    await showGuardianNotification({
      title: translate(loc, 'guardian.notifActiveTitle'),
      body: countryName ? translate(loc, 'guardian.notifActiveBody', { country: countryName }) : '',
      url: '/',
      tag: 'gtd-guardian-active',
    });
    return true;
  }, []);

  const disable = useCallback(() => {
    writeGuardianEnabled(false);
    setEnabled(false);
    setStatus('idle');
    setErrorKey(null);
    clearWatch(watchIdRef.current);
    watchIdRef.current = null;
  }, []);

  const checkNow = useCallback(async () => {
    setErrorKey(null);
    setChecking(true);
    setStatus('checking');
    try {
      const pos = await getCurrentPositionOnce();
      await evaluate(pos);
      setStatus('watching');
    } catch (err) {
      const code = (err as GeolocationPositionError)?.code;
      setStatus('error');
      setErrorKey(code === 1 ? 'guardian.errGeoDenied' : 'guardian.errGeoUnavailable');
    } finally {
      setChecking(false);
    }
  }, [evaluate]);

  const sendTest = useCallback(async () => {
    const loc = localeRef.current;
    await showGuardianNotification({
      title: translate(loc, 'guardian.notifTestTitle'),
      body: translate(loc, 'guardian.notifTestBody'),
      url: '/',
      tag: 'gtd-guardian-test',
    });
  }, []);

  // While enabled: watch GPS + periodic one-shot while the tab is visible.
  useEffect(() => {
    if (!enabled || !supported) return;
    if (notificationPermissionSafe() !== 'granted') {
      disable();
      return;
    }
    setStatus((s) => (s === 'idle' || s === 'error' ? 'watching' : s));
    const onPos = (pos: GeolocationPosition) => void evaluate(pos);
    const onErr = () => {
      /* transient GPS errors are ignored; the periodic check will retry */
    };
    watchIdRef.current = watchPosition(onPos, onErr);
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      getCurrentPositionOnce().then(onPos).catch(() => undefined);
    };
    const iv = setInterval(tick, RECHECK_MS);
    const onVis = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(iv);
      document.removeEventListener('visibilitychange', onVis);
      clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    };
  }, [enabled, supported, evaluate, disable]);

  return {
    supported,
    enabled,
    checking,
    status,
    errorKey,
    currentCountry,
    lastCountryName,
    activate,
    disable,
    checkNow,
    sendTest,
  };
}

function notificationPermissionSafe(): NotificationPermission | 'unsupported' {
  try {
    return typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported';
  } catch {
    return 'unsupported';
  }
}

