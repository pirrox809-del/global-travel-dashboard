"use client"

import * as React from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { RefreshCw } from "lucide-react"
import { cn } from "@/lib/utils"

export interface ShutterLine {
  /** Line text — animated one character at a time. */
  text: string
  /** Text colour classes for this line's characters. */
  className?: string
}

interface HeroShutterTextProps {
  /** One entry per visual line of the title. */
  lines: ShutterLine[]
  /** Responsive typography applied to every character. */
  charClassName?: string
  /** Heading level for semantics — the animated text itself is decorative. */
  headingLevel?: 1 | 2
  /** Show the small replay control under the title. */
  showReplay?: boolean
  /** Accessible label for the replay control. */
  replayLabel?: string
  className?: string
}

/** The three horizontal slices that sweep across each character.
 *  `dir` selects the sweep direction (left→right or right→left);
 *  colours are those of the supplied HeroText component. */
const SLICES = [
  {
    clipPath: "polygon(0 0, 100% 0, 100% 35%, 0 35%)",
    delay: 0,
    dir: "lr",
    className: "text-indigo-600 dark:text-emerald-400",
  },
  {
    clipPath: "polygon(0 35%, 100% 35%, 100% 65%, 0 65%)",
    delay: 0.1,
    dir: "rl",
    className: "text-zinc-800 dark:text-zinc-200",
  },
  {
    clipPath: "polygon(0 65%, 100% 65%, 100% 100%, 0 100%)",
    delay: 0.2,
    dir: "lr",
    className: "text-indigo-600 dark:text-emerald-400",
  },
] as const

/**
 * HeroShutterText — shutter-blinds title animation.
 *
 * Each character blurs in while three horizontal slices (top / middle /
 * bottom) sweep across it in alternating directions, creating a
 * "camera shutter" scan effect. Click the refresh control to replay.
 *
 * This is the supplied HeroText component (framer-motion: motion.span
 * blur-in + slice sweeps), adapted to this codebase: it keeps the
 * multi-line `lines` + replay + screen-reader props used by LandmarkHero,
 * typography comes from `charClassName` instead of the demo's fixed 15vw,
 * and the demo's full-screen backdrop (grid, corner accents, floating
 * button block) is dropped — the title sits inside the hero on the page
 * background. With reduced motion the blur/sweeps are skipped and the
 * title simply fades in (the site's mobile-lite/reduced-motion policy);
 * globals.css also neutralises the old CSS shutter classes on small
 * screens, which are no longer emitted here.
 */
export default function HeroShutterText({
  lines,
  charClassName = "text-[clamp(2.75rem,9vw,6rem)]",
  headingLevel = 1,
  showReplay = true,
  replayLabel = "Replay",
  className,
}: HeroShutterTextProps) {
  const [count, setCount] = React.useState(0)
  const prefersReducedMotion = !!useReducedMotion()
  const Heading = headingLevel === 1 ? "h1" : "h2"
  const fullText = lines.map((l) => l.text).join(" ")

  return (
    <div className={cn("flex flex-col items-center", className)}>
      <AnimatePresence mode="wait">
        <motion.div
          key={count}
          initial={prefersReducedMotion ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, transition: { duration: 0.25 } }}
          className="flex flex-col items-center"
        >
          {/* Real heading for screen readers / SEO; the animated text is decorative. */}
          <Heading className="sr-only">{fullText}</Heading>

          <span aria-hidden="true" className="flex flex-col items-center">
            {lines.map((line, li) => {
              // Offset so the reveal wave flows across consecutive lines.
              const start = lines.slice(0, li).reduce((acc, l) => acc + l.text.length, 0)
              return (
                <span key={li} className="flex flex-wrap justify-center">
                  {line.text.split("").map((char, ci) => {
                    // Same reveal wave timing as the framer version.
                    const delay = (start + ci) * 0.04 + 0.3
                    return (
                      <span
                        key={ci}
                        className="relative -mb-[0.12em] inline-block overflow-hidden px-[0.02em] pb-[0.12em] align-top"
                      >
                        {/* Main character — blur reveal, as in HeroText. */}
                        <motion.span
                          initial={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, filter: "blur(10px)" }
                          }
                          animate={{ opacity: 1, filter: "blur(0px)" }}
                          transition={{ delay, duration: 0.8 }}
                          className={cn(
                            "inline-block font-black leading-[1.05] tracking-tighter",
                            charClassName,
                            line.className
                          )}
                        >
                          {char === " " ? "\u00A0" : char}
                        </motion.span>

                        {/* Shutter slices — swept by framer-motion; skipped
                            for reduced motion. */}
                        {!prefersReducedMotion &&
                          SLICES.map((slice, si) => (
                            <motion.span
                              key={si}
                              initial={{
                                x: slice.dir === "lr" ? "-100%" : "100%",
                                opacity: 0,
                              }}
                              animate={{
                                x: slice.dir === "lr" ? "100%" : "-100%",
                                opacity: [0, 1, 0],
                              }}
                              transition={{
                                duration: 0.7,
                                delay: delay - 0.3 + slice.delay,
                                ease: "easeInOut",
                              }}
                              className={cn(
                                "pointer-events-none absolute inset-0 z-10 font-black leading-[1.05] tracking-tighter",
                                charClassName,
                                slice.className
                              )}
                              style={{ clipPath: slice.clipPath }}
                            >
                              {char === " " ? "\u00A0" : char}
                            </motion.span>
                          ))}
                      </span>
                    )
                  })}
                </span>
              )
            })}
          </span>
        </motion.div>
      </AnimatePresence>

      {/* Replay control */}
      {showReplay && (
        <motion.button
          type="button"
          whileHover={{ scale: 1.1, rotate: 180 }}
          whileTap={{ scale: 0.9 }}
          onClick={() => setCount((c) => c + 1)}
          aria-label={replayLabel}
          title={replayLabel}
          className="mt-4 grid size-8 place-items-center rounded-full border border-border/50 bg-background/60 text-muted-foreground backdrop-blur-md transition-colors hover:border-foreground/30 hover:text-foreground"
        >
          <RefreshCw className="size-3.5" aria-hidden="true" />
          <span className="sr-only">{replayLabel}</span>
        </motion.button>
      )}
    </div>
  )
}
