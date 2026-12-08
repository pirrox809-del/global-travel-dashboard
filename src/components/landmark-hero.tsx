'use client';

import { motion } from 'framer-motion';
import { ArrowRight, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import HeroShutterText from '@/components/ui/hero-shutter-text';
import { TiltedGridHero, type TiltedGridImage } from '@/components/ui/tilted-grid-hero';
import { useLanguage } from '@/components/language-provider';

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
 * LandmarkHero — the cinematic opening of the landing screen.
 *
 * A full-width band of real travel photography streams around a 3D
 * cylinder: the centre faces the viewer flat, the ends curl toward the
 * lens and fade into the page. The site's shutter title, subtitle and
 * call-to-action ride above the band, clear of the image stream.
 *
 * The band is transform-only (compositor-driven, zero per-frame JS) and
 * freezes to a still under prefers-reduced-motion — matching the site's
 * mobile-lite performance philosophy.
 */
export function LandmarkHero({ onEnter }: { onEnter: () => void }) {
  const { t } = useLanguage();

  return (
    <TiltedGridHero
      images={LANDMARKS}
      axis={58}
      className="relative h-[clamp(480px,72svh,640px)] w-full"
    >
      <div className="relative z-10 flex h-full w-full flex-col items-center justify-between py-8 text-center sm:py-10">
        {/* Above the image stream: badge + shutter title */}
        <div className="flex w-full flex-col items-center px-4 sm:px-6">
          <Badge
            variant="outline"
            className="gap-1.5 bg-background/60 px-3 py-1 text-xs backdrop-blur-md"
          >
            <Sparkles className="size-3 text-amber-500" />
            {t('intro.badge')}
          </Badge>
          <div className="mt-5">
            <HeroShutterText
              lines={[
                { text: t('intro.title1'), className: 'text-foreground' },
                { text: t('intro.title2'), className: 'text-muted-foreground' },
              ]}
              charClassName="text-[clamp(2.25rem,6vw,4rem)]"
              replayLabel={t('intro.replay')}
            />
          </div>
        </div>

        {/* Below the image stream: subtitle + call-to-action */}
        <div className="flex w-full flex-col items-center gap-5 px-4 pb-2 sm:px-6">
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-xl text-balance text-lg font-light text-foreground/80 sm:text-xl"
          >
            {t('intro.subtitle')}
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.55, ease: [0.22, 1, 0.36, 1] }}
          >
            <Button
              size="lg"
              onClick={onEnter}
              className="group h-12 gap-2 rounded-full border border-border/60 bg-background/60 px-8 text-base font-medium text-foreground backdrop-blur-md transition-all hover:border-foreground/30 hover:bg-foreground hover:text-background"
            >
              {t('intro.cta')}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </Button>
          </motion.div>
        </div>
      </div>
    </TiltedGridHero>
  );
}
