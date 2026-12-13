"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";

export type SunMoonTheme = "light" | "dark";

export interface SunMoonThemeToggleProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "children"> {
  theme?: SunMoonTheme;
  defaultTheme?: SunMoonTheme;
  onThemeChange?: (theme: SunMoonTheme) => void;
  syncDocument?: boolean;
  storageKey?: string;
  duration?: number;
  size?: number;
  classNames?: { sun?: string; moon?: string };
  sky?: boolean;
  ref?: React.Ref<HTMLButtonElement>;
}

type CelestialBody = { side: -1 | 1; spin: number };

const MOON: CelestialBody = { side: -1, spin: 25 };
const SUN: CelestialBody = { side: 1, spin: 120 };
const ARC_RADIUS = 115;
const QUARTER_TURN = Math.PI / 2;
const KEYFRAME_STEPS = 30;
const BODY_CLASS = "pointer-events-none absolute inset-0 flex items-center justify-center";
const SKY_CLASS = "pointer-events-none absolute inset-0 -z-10";
const NIGHT_SKY = "linear-gradient(180deg, #090f2a 0%, #16204b 60%, #2a2f66 100%)";
const DAY_SKY = "linear-gradient(180deg, #4ea8ff 0%, #9fd3ff 60%, #e3f3ff 100%)";
const STARS = [
  { x: 24, y: 22, r: 1.6, t: 2100 },
  { x: 66, y: 16, r: 1.2, t: 2600 },
  { x: 80, y: 42, r: 1.8, t: 1900 },
  { x: 38, y: 58, r: 1.1, t: 2900 },
  { x: 58, y: 74, r: 1.4, t: 2300 },
  { x: 14, y: 72, r: 1.2, t: 2500 },
];
const SKY_EASING = "cubic-bezier(0.65, 0, 0.35, 1)";

function arcPoint(side: number, angle: number) {
  return { x: side * ARC_RADIUS * Math.sin(angle), y: ARC_RADIUS * (1 - Math.cos(angle)) };
}

function easeInCubic(t: number) {
  return t * t * t;
}

function easeOutBack(t: number) {
  const overshoot = 1.4;
  return 1 + (overshoot + 1) * (t - 1) ** 3 + overshoot * (t - 1) ** 2;
}

function settingKeyframes({ side, spin }: CelestialBody): Keyframe[] {
  return Array.from({ length: KEYFRAME_STEPS + 1 }, (_, i) => {
    const t = i / KEYFRAME_STEPS;
    const travelled = easeInCubic(t);
    const { x, y } = arcPoint(side, travelled * QUARTER_TURN);
    return {
      offset: t,
      transform: `translate(${x}%, ${y}%) rotate(${side * spin * travelled}deg)`,
      opacity: t < 0.55 ? 1 : (1 - t) / 0.45,
    };
  });
}

function risingKeyframes({ side, spin }: CelestialBody): Keyframe[] {
  return Array.from({ length: KEYFRAME_STEPS + 1 }, (_, i) => {
    const t = i / KEYFRAME_STEPS;
    const remaining = 1 - easeOutBack(t);
    const { x, y } = arcPoint(side, remaining * QUARTER_TURN);
    return {
      offset: t,
      transform: `translate(${x}%, ${y}%) rotate(${side * spin * remaining}deg) scale(${1 - 0.28 * remaining})`,
      opacity: Math.min(1, t / 0.3),
    };
  });
}

const KEYFRAMES = {
  moonSets: settingKeyframes(MOON),
  moonRises: risingKeyframes(MOON),
  sunSets: settingKeyframes(SUN),
  sunRises: risingKeyframes(SUN),
};

const useIsomorphicLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function readDocumentTheme(): SunMoonTheme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

/**
 * Apply the theme to <html>. The class swap itself is instant: the
 * expensive style recalculation (~90-150ms of long tasks on a full
 * dashboard page) happens here, and the *visual* smoothness is provided
 * by the View Transition crossfade started in `toggle()` — the browser
 * snapshots the old theme, runs this callback off-screen, then crossfades
 * the two snapshots on the compositor. The previous implementation
 * injected a `* { transition: … }` rule animating every element's colours
 * for the full duration, which repainted the whole page on every frame
 * and visibly stuttered on hybrid-GPU laptops. `duration` is kept in the
 * signature for API compatibility but no longer drives a global fade.
 */
function applyDocumentTheme(theme: SunMoonTheme, _duration?: number) {
  void _duration;
  document.documentElement.classList.toggle("dark", theme === "dark");
}

function swapBodies(
  moon: HTMLElement | null,
  sun: HTMLElement | null,
  skies: { night: HTMLElement | null; day: HTMLElement | null },
  flight: { current: Animation[] },
  next: SunMoonTheme,
  duration: number,
) {
  if (flight.current.length > 0) {
    for (const animation of flight.current) animation.reverse();
    return;
  }
  if (!moon || !sun || typeof moon.animate !== "function" || prefersReducedMotion()) return;
  const toLight = next === "light";
  const setting = (toLight ? moon : sun).animate(toLight ? KEYFRAMES.moonSets : KEYFRAMES.sunSets, {
    duration: duration * 0.65,
    fill: "both",
  });
  const rising = (toLight ? sun : moon).animate(toLight ? KEYFRAMES.sunRises : KEYFRAMES.moonRises, {
    duration: duration * 0.64,
    delay: duration * 0.36,
    fill: "both",
  });
  const pair = [setting, rising];
  if (skies.night && skies.day) {
    const skyOptions = { duration, easing: SKY_EASING, fill: "both" as const };
    pair.push(
      skies.night.animate([{ opacity: toLight ? 1 : 0 }, { opacity: toLight ? 0 : 1 }], skyOptions),
      skies.day.animate([{ opacity: toLight ? 0 : 1 }, { opacity: toLight ? 1 : 0 }], skyOptions),
    );
  }
  flight.current = pair;
  Promise.all(pair.map((animation) => animation.finished)).then(
    () => {
      if (flight.current !== pair) return;
      flight.current = [];
      for (const animation of pair) animation.cancel();
    },
    (error: unknown) => {
      if (!(error instanceof DOMException && error.name === "AbortError")) throw error;
    },
  );
}

export function SunMoonThemeToggle({
  theme: controlledTheme,
  defaultTheme = "dark",
  onThemeChange,
  syncDocument = true,
  storageKey,
  duration = 480,
  size = 40,
  classNames,
  sky = true,
  ref,
  className,
  style,
  onClick,
  ...rest
}: SunMoonThemeToggleProps) {
  const isControlled = controlledTheme !== undefined;
  const [internalTheme, setInternalTheme] = React.useState<SunMoonTheme>(defaultTheme);
  const [mounted, setMounted] = React.useState(false);
  const theme = controlledTheme ?? internalTheme;
  const moonRef = React.useRef<HTMLSpanElement>(null);
  const sunRef = React.useRef<HTMLSpanElement>(null);
  const nightRef = React.useRef<HTMLSpanElement>(null);
  const dayRef = React.useRef<HTMLSpanElement>(null);
  const flight = React.useRef<Animation[]>([]);
  const committed = React.useRef({ theme, mounted });
  const initialized = React.useRef(false);

  React.useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    if (!isControlled) {
      const stored = storageKey ? window.localStorage.getItem(storageKey) : null;
      const initial: SunMoonTheme =
        stored === "light" || stored === "dark" ? stored : syncDocument ? readDocumentTheme() : defaultTheme;
      setInternalTheme(initial);
      if (syncDocument && initial !== readDocumentTheme()) {
        document.documentElement.classList.toggle("dark", initial === "dark");
      }
    }
    setMounted(true);
  }, [isControlled, defaultTheme, storageKey, syncDocument]);

  React.useEffect(() => {
    if (!syncDocument || isControlled) return;
    const observer = new MutationObserver(() => setInternalTheme(readDocumentTheme()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [syncDocument, isControlled]);

  useIsomorphicLayoutEffect(() => {
    const before = committed.current;
    committed.current = { theme, mounted };
    if (before.mounted && before.theme !== theme) {
      swapBodies(moonRef.current, sunRef.current, { night: nightRef.current, day: dayRef.current }, flight, theme, duration);
    }
  }, [theme, mounted, duration]);

  React.useEffect(() => {
    const night = nightRef.current;
    if (!night || !sky || prefersReducedMotion() || typeof night.animate !== "function") return;
    const twinkles = [...night.querySelectorAll<HTMLElement>("[data-star]")].map((star, index) =>
      star.animate([{ opacity: 0.35 }, { opacity: 1 }, { opacity: 0.35 }], {
        duration: STARS[index]?.t ?? 2400,
        delay: -index * 530,
        iterations: Infinity,
        easing: "ease-in-out",
      }),
    );
    return () => twinkles.forEach((animation) => animation.cancel());
  }, [sky]);

  React.useEffect(() => {
    const pending = flight;
    return () => {
      for (const animation of pending.current) animation.cancel();
    };
  }, []);

  const toggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    if (event.defaultPrevented) return;
    const next: SunMoonTheme = theme === "dark" ? "light" : "dark";
    if (!isControlled) setInternalTheme(next);
    if (storageKey) window.localStorage.setItem(storageKey, next);
    if (syncDocument) {
      // View Transitions crossfade: the browser snapshots the current
      // theme, runs the class swap inside the callback (off-screen), then
      // crossfades old→new on the compositor. This hides the ~90-150ms
      // style-recalc long tasks that made a direct colour transition
      // stutter. Falls back to an instant swap when unsupported (Firefox,
      // Safari < 18) or when the user prefers reduced motion.
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => { finished: Promise<void> };
      };
      const canAnimate =
        typeof doc.startViewTransition === "function" && !prefersReducedMotion();
      if (canAnimate) {
        try {
          const vt = doc.startViewTransition!(() => applyDocumentTheme(next));
          // Swallow rejections (e.g. transition skipped when the tab is
          // hidden) so they never surface as unhandled promise errors.
          vt.finished.catch(() => {});
        } catch {
          applyDocumentTheme(next);
        }
      } else {
        applyDocumentTheme(next);
      }
    }
    onThemeChange?.(next);
  };

  const restingStyle = (body: CelestialBody, visible: boolean): React.CSSProperties => ({
    transform: visible ? "none" : `translate(${body.side * ARC_RADIUS}%, ${ARC_RADIUS}%)`,
    opacity: mounted && visible ? 1 : 0,
  });

  return (
    <button
      ref={ref}
      type="button"
      data-slot="theme-toggle"
      data-state={theme}
      aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      className={cx(
        "relative isolate inline-flex shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full",
        "border border-border text-foreground transition-[filter,background-color]",
        sky ? "bg-background hover:brightness-110" : "bg-background hover:bg-muted",
        "focus-visible:[outline:2px_solid_transparent] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
      style={{ width: size, height: size, ...style }}
      onClick={toggle}
      {...rest}
    >
      {sky && (
        <>
          <span
            ref={nightRef}
            aria-hidden
            data-sky="night"
            className={SKY_CLASS}
            style={{ background: NIGHT_SKY, opacity: mounted ? (theme === "dark" ? 1 : 0) : 0 }}
          >
            {STARS.map((star, index) => (
              <span
                key={index}
                data-star
                className="absolute rounded-full bg-white"
                style={{ left: `${star.x}%`, top: `${star.y}%`, width: star.r * 2, height: star.r * 2, opacity: 0.6 }}
              />
            ))}
          </span>
          <span
            ref={dayRef}
            aria-hidden
            data-sky="day"
            className={SKY_CLASS}
            style={{ background: DAY_SKY, opacity: mounted ? (theme === "light" ? 1 : 0) : 0 }}
          />
        </>
      )}
      <span
        ref={moonRef}
        aria-hidden
        data-body="moon"
        className={cx(BODY_CLASS, classNames?.moon ?? "text-amber-200 drop-shadow-[0_0_8px_rgba(252,211,77,0.6)]")}
        style={restingStyle(MOON, theme === "dark")}
      >
        <Moon className="size-1/2" fill="currentColor" />
      </span>
      <span
        ref={sunRef}
        aria-hidden
        data-body="sun"
        className={cx(BODY_CLASS, classNames?.sun ?? "text-orange-400 drop-shadow-[0_0_10px_rgba(251,146,60,0.7)]")}
        style={restingStyle(SUN, theme === "light")}
      >
        <Sun className="size-1/2" />
      </span>
    </button>
  );
}

export default SunMoonThemeToggle;
