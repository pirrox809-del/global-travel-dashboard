'use client';

import { motion } from 'framer-motion';
import dynamic from 'next/dynamic';
import { ArrowRight, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import HeroShutterText from '@/components/ui/hero-shutter-text';
import { TiltedGridHero, type TiltedGridImage } from '@/components/ui/tilted-grid-hero';
import { useLanguage } from '@/components/language-provider';

// The WebGL globe library (cobe) is the heaviest single dependency on the
// landing screen, but its canvas starts fully transparent and fades in
// over 1.2s. Loading it asynchronously keeps it out of the first paint —
// the title, badge and CTA render immediately and the globe fades in a
// fraction of a second later, exactly as it does today.
const GlobeCdn = dynamic(
  () => import('@/components/ui/cobe-globe-cdn').then((m) => m.GlobeCdn),
  { ssr: false },
);

/** Build a CDN URL for an Unsplash photo id (16:9-cropped by the band's tiles). */
const unsplash = (id: string) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=70`;

/**
 * Real-world travel photography streamed through the band — every photo
 * hand-verified: Colosseum, Eiffel Tower, Taj Mahal, Machu Picchu, Great
 * Wall, Golden Gate, Parthenon, Santorini, Kyoto, Bali, Horseshoe Bend,
 * Rio de Janeiro, Venice and New York. One landmark per tile; the row
 * plays through the whole list however few tiles the frame needs.
 */
const LANDMARKS: TiltedGridImage[] = [
  { src: unsplash('1552832230-c0197dd311b5'), alt: 'Colosseum, Rome, Italy' },
  { src: unsplash('1511739001486-6bfe10ce785f'), alt: 'Eiffel Tower, Paris, France' },
  { src: unsplash('1564507592333-c60657eea523'), alt: 'Taj Mahal, Agra, India' },
  { src: unsplash('1587595431973-160d0d94add1'), alt: 'Machu Picchu, Peru' },
  { src: unsplash('1508804185872-d7badad00f7d'), alt: 'Great Wall of China' },
  { src: unsplash('1449034446853-66c86144b0ad'), alt: 'Golden Gate Bridge, San Francisco' },
  { src: unsplash('1555993539-1732b0258235'), alt: 'Parthenon, Athens, Greece' },
  { src: unsplash('1570077188670-e3a8d69ac5ff'), alt: 'Oia, Santorini, Greece' },
  { src: unsplash('1493976040374-85c8e12f0c0e'), alt: 'Yasaka Pagoda, Kyoto, Japan' },
  { src: unsplash('1537996194471-e657df975ab4'), alt: 'Ulun Danu Temple, Bali, Indonesia' },
  { src: unsplash('1474044159687-1ee9f3a51722'), alt: 'Horseshoe Bend, Arizona, USA' },
  { src: unsplash('1483729558449-99ef09a8c325'), alt: 'Sugarloaf Mountain, Rio de Janeiro, Brazil' },
  { src: unsplash('1558271736-cd043ef2e855'), alt: 'Grand Canal, Venice, Italy' },
  { src: unsplash('1496442226666-8d4d0e62e6e9'), alt: 'Times Square, New York City, USA' },
];

/**
 * LandmarkHero — the opening of the landing screen, in two clean layers.
 *
 * Layer 1 — globe + text: the interactive 3D globe leads the screen (the
 * user's very first glance), then badge, shutter title, subtitle and
 * call-to-action sit below it on the page's own background, in normal
 * flow. Nothing rides on top of the photos any more, so the title can
 * never collide with the image stream whatever the viewport does.
 * Everything is deliberately generous: the globe, the title and the
 * band's tiles read as hero-scale elements, not thumbnails.
 *
 * Layer 2 — the band: the same curved 3D stream of landmark photography,
 * now as its own strip that fills whatever height the text leaves free,
 * pinned to the bottom edge of the first screen. The fold always lands on
 * the strip (which may continue below) and never slices any content.
 *
 * The band is transform-only (compositor-driven, zero per-frame JS) and
 * freezes to a still under prefers-reduced-motion — matching the site's
 * mobile-lite performance philosophy.
 */
export function LandmarkHero({ onEnter }: { onEnter: () => void }) {
  const { t } = useLanguage();

  // Desktop: natural flow (min-height, band below grows to the fold).
  // Mobile (<sm): locked to exactly one screen height with the compact
  // globe/type above, so the photo strip never falls off the bottom or
  // under the gesture bar. The previous change applied the locked height
  // at every width — on desktop the generous globe+title stack then
  // squeezed the band out of view and it overlapped Act 2.
  return (
    <section className="relative flex min-h-[100dvh] w-full flex-col max-sm:h-[100dvh] max-sm:overflow-hidden">
      {/* Layer 1 — globe + text on the clean page background. The globe
          leads: it is the first thing the eye meets, sitting above the
          badge and the "Global Travel Dashboard" shutter title. */}
      <div className="flex w-full shrink-0 flex-col items-center px-4 pt-8 text-center sm:px-6 sm:pt-12 [padding-top:max(1.25rem,calc(1.25rem+env(safe-area-inset-top,0px)))] [padding-left:max(1rem,env(safe-area-inset-left,0px))] [padding-right:max(1.5rem,env(safe-area-inset-right,0px))] sm:[padding-top:max(3rem,calc(3rem+env(safe-area-inset-top,0px)))]">
        {/* Interactive 3D globe (cobe) — auto-rotates, drag to spin,
            CDN markers + arcs show fake traffic between major cities. */}
        <motion.div
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
          className="relative mb-4 h-36 w-36 sm:mb-7 sm:h-72 sm:w-72 lg:h-80 lg:w-80"
        >
          <GlobeCdn />
        </motion.div>

        <Badge
          variant="outline"
          className="gap-1.5 bg-background/60 px-4 py-1.5 text-sm backdrop-blur-md"
        >
          <Sparkles className="size-3.5 text-amber-500" />
          {t('intro.badge')}
        </Badge>
        <div className="mt-4 sm:mt-5">
          <HeroShutterText
            lines={[
              { text: t('intro.title1'), className: 'text-foreground' },
              { text: t('intro.title2'), className: 'text-muted-foreground' },
            ]}
            charClassName="text-[clamp(2.25rem,9vw,5rem)] sm:text-[clamp(2.75rem,7vw,5rem)]"
            replayLabel={t('intro.replay')}
          />
        </div>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="mt-4 max-w-2xl text-balance text-base font-light text-foreground/80 sm:mt-6 sm:text-2xl"
        >
          {t('intro.subtitle')}
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="mt-5 sm:mt-7"
        >
          <Button
            size="lg"
            onClick={onEnter}
            className="group h-14 gap-2 rounded-full border border-border/60 bg-background/60 px-10 text-lg font-medium text-foreground backdrop-blur-md transition-all hover:border-foreground/30 hover:bg-foreground hover:text-background"
          >
            {t('intro.cta')}
            <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" />
          </Button>
        </motion.div>
      </div>

      {/* Layer 2 — the landmark photo stream, its own strip below the text,
          growing to meet the fold. The strip is absolutely positioned inside
          this flex-sized wrapper: the section's height is `min-height` based
          (indefinite for percentage resolution), so `h-full` would collapse
          to 0 under size containment — inset-0 always tracks the wrapper. */}
      <div className="relative mt-4 min-h-[clamp(210px,30dvh,480px)] w-full flex-1 sm:mt-6 max-sm:min-h-0 [margin-bottom:env(safe-area-inset-bottom,0px)]">
        <TiltedGridHero
          images={LANDMARKS}
          axis={50}
          tileHeight={50}
          tileHeightMobile={38}
          curve={64}
          className="absolute inset-0"
        />
      </div>
    </section>
  );
}
