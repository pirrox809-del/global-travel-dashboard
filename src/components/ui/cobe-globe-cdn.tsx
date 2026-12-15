"use client"

import { useEffect, useRef, useCallback, useMemo } from "react"
import createGlobe from "cobe"

interface CdnMarker {
  id: string
  location: [number, number]
  region: string
}

interface CdnArc {
  id: string
  from: [number, number]
  to: [number, number]
}

interface GlobeCdnProps {
  markers?: CdnMarker[]
  arcs?: CdnArc[]
  className?: string
  speed?: number
}

// Seven regions, each at least a quarter-turn from its neighbours, so the
// anchored monument pins can never collide as the globe turns. The denser
// Northern Europe / SE Asia cluster is left out on purpose.
const defaultMarkers: CdnMarker[] = [
  { id: "cdn-iad", location: [38.95, -77.45], region: "iad1" },
  { id: "cdn-sfo", location: [37.62, -122.38], region: "sfo1" },
  { id: "cdn-cdg", location: [49.01, 2.55], region: "cdg1" },
  { id: "cdn-hnd", location: [35.55, 139.78], region: "hnd1" },
  { id: "cdn-syd", location: [-33.95, 151.18], region: "syd1" },
  { id: "cdn-gru", location: [-23.43, -46.47], region: "gru1" },
  { id: "cdn-bom", location: [19.09, 72.87], region: "bom1" },
]

/**
 * Mini landmark silhouettes rendered at the exact anchor points, at the
 * same tiny scale as the old spinning pyramids (~10px). Fill is dark ink
 * with a soft white outline so the pin stays readable on the light dotted
 * globe without any backdrop pill. Keep each viewBox 24x24 so the glyphs
 * occupy a consistent, balanced footprint.
 */
const LANDMARK_GLYPHS: Record<
  string,
  { path: string; label: string }
> = {
  "cdn-iad": {
    label: "Statue of Liberty",
    path: "M12 2l1 2.5 2 .2-1.8 1.3.5 2.7L12 7.3 10.3 8.7l.5-2.7L9 4.7l2-.2zM11 9h2v5h-2zM8 14h8l1 8H7zM6 22h12v1.2H6z",
  },
  "cdn-sfo": {
    label: "Golden Gate Bridge",
    path: "M2 3h3v13H2zM19 3h3v13h-3zM1 10h22v2.4H1zM3 12.4h18v2H3zM7 14.4v3M12 14.4v3M17 14.4v3M4 16h16v2H4zM2 18h20v2.6H2zM5 20.6h14v1.4H5z",
  },
  "cdn-cdg": {
    label: "Eiffel Tower",
    path: "M11 1h2l1 4h2.5l-2.2 2 .8 2.6L12 8.2 8.9 9.6l.8-2.6L7.5 5H10zM10.2 11h3.6l2.2 11h-2.4l-.9-5.6h-1.4L10.4 22H8zM9.4 13h5.2l.5 2.4H8.9zM8 17.8h8l.8 4.2H7.2z",
  },
  "cdn-hnd": {
    label: "Tokyo Tower",
    path: "M11.8 1h.4v.9zM11.3 3.2h1.4l1.5 1.6h-2.6L13 10h2.2l-1.5 5.2h-.9l-1 2.8h.6l.7 4H6.9l.7-4h.6l-1-2.8h-.9L4.8 10H7l1.4-5.2H5.8zM10.6 6.8h2.8l-.9 3.4h-1zM9.4 17.4h5.2l.5 2.6H8.9zM8.3 21h7.4l.7 2H7.6z",
  },
  "cdn-syd": {
    label: "Sydney Opera House",
    path: "M5 17c3.5-.5 5.5-3 6.2-7.5C12 5.9 12.2 4 14.3 2.4c-.1 2.8-1 5-2.4 7.3 3.4-1 6.3.5 7.9 3.8-2.6-.9-4.8-.7-6.9.8H20l.8 2.3H3.2zM3.5 20.7h17v1.3h-17z",
  },
  "cdn-gru": {
    label: "Sugarloaf Mountain",
    path: "M2 20.5h5.5c.8-3.6 3-7 6.2-10.5.3 3.7.7 7 1.8 10.5h6.5l.5 1.5H1.5zM15 6c-.6 1.6-1.1 3.2-1.4 4.8.9-1 2.2-1.6 3.4-1.6.6 0 1.2.1 1.7.4C18.8 7 17 5.5 15 6z",
  },
  "cdn-bom": {
    label: "Taj Mahal",
    path: "M12 1c.8 2 1.2 3.8 1.2 5.6 1.8.5 3.5 1.7 4.9 3.6L19.7 13H4.3L5.9 10.2c1.4-1.9 3.1-3.1 4.9-3.6C10.8 4.8 11.2 3 12 1zM5.4 13h13.2l-.7 6H6.1zM4.8 19h14.4l.8 3H4zM2.6 22h18.8v1H2.6z",
  },
}

const defaultArcs: CdnArc[] = [
  { id: "cdn-arc-1", from: [38.95, -77.45], to: [49.01, 2.55] },
  { id: "cdn-arc-2", from: [37.62, -122.38], to: [35.55, 139.78] },
  { id: "cdn-arc-4", from: [38.95, -77.45], to: [-23.43, -46.47] },
  { id: "cdn-arc-5", from: [35.55, 139.78], to: [-33.95, 151.18] },
  { id: "cdn-arc-6", from: [49.01, 2.55], to: [19.09, 72.87] },
]

/** Coarse pointer = touch-primary device (phones/tablets). */
function isCoarsePointer(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches
}

export function GlobeCdn({
  markers = defaultMarkers,
  arcs = defaultArcs,
  className = "",
  speed = 0.003,
}: GlobeCdnProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pointerInteracting = useRef<{ x: number; y: number } | null>(null)
  const dragOffset = useRef({ phi: 0, theta: 0 })
  const phiOffsetRef = useRef(0)
  const thetaOffsetRef = useRef(0)
  const isPausedRef = useRef(false)

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    pointerInteracting.current = { x: e.clientX, y: e.clientY }
    if (canvasRef.current) canvasRef.current.style.cursor = "grabbing"
    isPausedRef.current = true
  }, [])

  const handlePointerUp = useCallback(() => {
    if (pointerInteracting.current !== null) {
      phiOffsetRef.current += dragOffset.current.phi
      thetaOffsetRef.current += dragOffset.current.theta
      dragOffset.current = { phi: 0, theta: 0 }
    }
    pointerInteracting.current = null
    if (canvasRef.current) canvasRef.current.style.cursor = "grab"
    isPausedRef.current = false
  }, [])

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (pointerInteracting.current !== null) {
        dragOffset.current = {
          phi: (e.clientX - pointerInteracting.current.x) / 300,
          theta: (e.clientY - pointerInteracting.current.y) / 1000,
        }
      }
    }
    window.addEventListener("pointermove", handlePointerMove, { passive: true })
    window.addEventListener("pointerup", handlePointerUp, { passive: true })
    return () => {
      window.removeEventListener("pointermove", handlePointerMove)
      window.removeEventListener("pointerup", handlePointerUp)
    }
  }, [handlePointerUp])

  useEffect(() => {
    if (!canvasRef.current) return
    const canvas = canvasRef.current
    let globe: ReturnType<typeof createGlobe> | null = null
    let animationId: number
    let phi = 0

    function init() {
      const width = canvas.offsetWidth
      if (width === 0 || globe) return

      // Mobile GPU budget: fewer dot samples + capped pixel ratio. On a
      // 256–320px globe the density difference is imperceptible.
      const coarse = isCoarsePointer()
      globe = createGlobe(canvas, {
      devicePixelRatio: Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2),
      width, height: width,
      phi: 0, theta: 0.2, dark: 0, diffuse: 1.5,
      mapSamples: coarse ? 10000 : 16000, mapBrightness: 10,
      baseColor: [1, 1, 1],
      markerColor: [0, 0, 0],
      glowColor: [0.94, 0.93, 0.91],
      markerElevation: 0.02,
      markers: markers.map((m) => ({ location: m.location, size: 0.012, id: m.id })),
      arcs: arcs.map((a) => ({ from: a.from, to: a.to, id: a.id })),
      arcColor: [0, 0, 0],
      arcWidth: 0.5, arcHeight: 0.25, opacity: 0.7,
    })
    // Phones: throttle the render loop to ~30fps (half the draw calls,
    // imperceptible on a slowly rotating globe) and double the per-frame
    // rotation step so the visual speed stays identical.
    let lastT = 0
    function animate(ts: number) {
      animationId = requestAnimationFrame(animate)
      if (coarse && ts - lastT < 33) return
      lastT = ts
      if (!isPausedRef.current) phi += coarse ? speed * 2 : speed
      globe!.update({
        phi: phi + phiOffsetRef.current + dragOffset.current.phi,
        theta: 0.2 + thetaOffsetRef.current + dragOffset.current.theta,
      })
    }
      animationId = requestAnimationFrame(animate)
      setTimeout(() => canvas && (canvas.style.opacity = "1"))
    }

    if (canvas.offsetWidth > 0) {
      init()
    } else {
      const ro = new ResizeObserver((entries) => {
        if (entries[0]?.contentRect.width > 0) {
          ro.disconnect()
          init()
        }
      })
      ro.observe(canvas)
    }

    return () => {
      if (animationId) cancelAnimationFrame(animationId)
      if (globe) globe.destroy()
    }
  }, [markers, arcs, speed])

  // Mini landmark glyph for a marker. Falls back to a tiny circle if a
  // marker is supplied without a glyph so a custom list can never break.
  const landmarkGlyph = (id: string) => {
    const glyph = LANDMARK_GLYPHS[id]
    if (glyph) {
      return (
        <svg
          viewBox="0 0 24 24"
          width="14"
          height="14"
          aria-label={glyph.label}
          role="img"
          style={{
            display: "block",
            filter: "drop-shadow(0 0 2px rgba(255,255,255,0.95)) drop-shadow(0 1px 2px rgba(0,0,0,0.25))",
          }}
        >
          <path d={glyph.path} fill="#141414" />
        </svg>
      )
    }
    return (
      <svg
        viewBox="0 0 24 24"
        width="12"
        height="12"
        aria-hidden="true"
        style={{
          display: "block",
          filter: "drop-shadow(0 0 2px rgba(255,255,255,0.95))",
        }}
      >
        <circle cx="12" cy="12" r="5" fill="#141414" />
      </svg>
    )
  }

  // Markers are static per `markers` prop — memoize so re-renders never
  // re-create their DOM nodes.
  const markerNodes = useMemo(
    () =>
      markers.map((m) => (
        <div
          key={m.id}
          style={{
            position: "absolute",
            // @ts-expect-error CSS Anchor Positioning
            positionAnchor: `--cobe-${m.id}`,
            bottom: "anchor(top)",
            left: "anchor(center)",
            translate: "-50% 0",
            display: "flex",
            flexDirection: "column" as const,
            alignItems: "center",
            gap: 6,
            pointerEvents: "none" as const,
            opacity: `var(--cobe-visible-${m.id}, 0)`,
            filter: `blur(calc((1 - var(--cobe-visible-${m.id}, 0)) * 8px))`,
            transition: "opacity 0.3s, filter 0.3s",
          }}
        >
          {landmarkGlyph(m.id)}
        </div>
      )),
    [markers]
  )

  return (
    <div className={`relative aspect-square select-none ${className}`}>
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        style={{
          width: "100%", height: "100%", cursor: "grab", opacity: 0,
          transition: "opacity 1.2s ease", borderRadius: "50%", touchAction: "none",
        }}
      />
      {markerNodes}
    </div>
  )
}
