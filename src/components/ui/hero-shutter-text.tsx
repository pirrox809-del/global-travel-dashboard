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
 *  `dir` selects the CSS sweep keyframes (left→right or right→left). */
const SLICES = [
  { clipPath: "polygon(0 0, 100% 0, 100% 35%, 0 35%)", delay: 0, dir: "lr" },
  { clipPath: "polygon(0 35%, 100% 35%, 100% 65%, 0 65%)", delay: 0.1, dir: "rl" },
  { clipPath: "polygon(0 65%, 100% 65%, 100% 100%, 0 100%)", delay: 0.2, dir: "lr" },
] as const

/** Accent colour for the outer slices — matches the site's amber palette. */
const ACCENT = "text-amber-600 dark:text-amber-400"

/**
 * HeroShutterText — shutter-blinds title animation.
 *
 * Each character blurs in while three horizontal slices (top / middle /
 * bottom) sweep across it in alternating directions, creating a
 * "camera shutter" scan effect. Click the refresh control to replay.
 *
 * Performance: the reveal and sweeps run as CSS keyframes (compositor-
 * driven) instead of framer-motion's per-frame JS updates — identical
 * visuals, a fraction of the main-thread work on phones, where 40+
 * characters × 4 animated spans each used to be a JS animation loop.
 * The replay control remounts the subtree (`key={count}`), which resets
 * the CSS animations — same behaviour as before.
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
                        {/* Main character — blur reveal (CSS keyframes). */}
                        <span
                          className={cn(
                            "inline-block font-black leading-[1.05] tracking-tighter",
                            charClassName,
                            line.className,
                            prefersReducedMotion ? "shutter-char-rm" : "shutter-char"
                          )}
                          style={{ animationDelay: `${delay}s` }}
                        >
                          {char === " " ? "\u00A0" : char}
                        </span>

                        {/* Shutter slices — skipped for reduced motion. */}
                        {!prefersReducedMotion &&
                          SLICES.map((slice, si) => (
                            <span
                              key={si}
                              className={cn(
                                "shutter-slice pointer-events-none absolute inset-0 z-10 font-black leading-[1.05] tracking-tighter",
                                charClassName,
                                si === 1 ? line.className : ACCENT,
                                slice.dir === "lr" ? "shutter-slice-lr" : "shutter-slice-rl"
                              )}
                              style={{
                                clipPath: slice.clipPath,
                                animationDelay: `${delay + slice.delay}s`,
                              }}
                            >
                              {char === " " ? "\u00A0" : char}
                            </span>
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
