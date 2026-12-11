'use client';

import { motion } from 'framer-motion';
import { CloudSun, Euro, ShieldCheck, Sparkles } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useLanguage } from '@/components/language-provider';
import { LanguageSwitcher } from '@/components/language-switcher';
import { SunMoonThemeToggle } from '@/components/ui/sun-moon-theme-toggle';
import { GlobeCdn } from '@/components/ui/cobe-globe-cdn';
import { LandmarkHero } from '@/components/landmark-hero';

/**
 * IntroScreen — the landing / hero screen shown on first visit.
 *
 * Two acts, each a full screen:
 * 1. The cinematic opening (<LandmarkHero />): title and call-to-action on
 *    the clean background, the landmark photo strip pinned underneath.
 * 2. The interactive globe with the body line and the four feature pills.
 */
export function IntroScreen({ onEnter }: { onEnter: () => void }) {
  const { t } = useLanguage();

  const features = [
    { icon: <CloudSun className="size-5 text-amber-500" />, title: t('intro.feat.weather.title'), desc: t('intro.feat.weather.desc') },
    { icon: <Euro className="size-5 text-emerald-600" />, title: t('intro.feat.exchange.title'), desc: t('intro.feat.exchange.desc') },
    { icon: <ShieldCheck className="size-5 text-rose-500" />, title: t('intro.feat.advisory.title'), desc: t('intro.feat.advisory.desc') },
    { icon: <Sparkles className="size-5 text-violet-500" />, title: t('intro.feat.curated.title'), desc: t('intro.feat.curated.desc') },
  ];

  return (
    <motion.div
      key="intro"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.4 } }}
      className="relative z-10 flex min-h-screen flex-col"
    >
      {/* Floating controls top-right */}
      <div className="absolute right-4 top-4 z-20 flex items-center gap-2 sm:right-6 sm:top-6">
        <LanguageSwitcher />
        <SunMoonThemeToggle size={36} />
      </div>

      {/* Act 1 — the cinematic landmark photo band.
          Real photos of world landmarks stream around a curved 3D row in a
          full-screen act: title and call-to-action on the clean background
          above, the photo strip pinned underneath them. */}
      <LandmarkHero onEnter={onEnter} />

      {/* Act 2 — interactive globe, feature pills, hint.
          Its own full screen, content centred: the fold always falls on
          the photo band above (a strip that may continue) or between the
          two acts, never through the globe sphere. */}
      <div className="mx-auto flex min-h-[100svh] w-full max-w-4xl flex-col items-center justify-center px-4 py-12 text-center sm:px-6">
        {/* Interactive 3D globe (cobe) — auto-rotates, drag to spin,
            CDN markers + arcs show fake traffic between major cities. */}
        <motion.div
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
          className="relative mb-8 h-56 w-56 sm:h-72 sm:w-72"
        >
          <GlobeCdn />
        </motion.div>

        {/* Body */}
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-xl text-balance text-base font-light text-foreground/80 sm:text-lg"
        >
          {t('intro.body')}
        </motion.p>

        {/* Feature pills — 2x2 grid on mobile, 4-col on desktop */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="mt-8 grid w-full max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4"
        >
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, delay: 0.55 + i * 0.08, ease: 'easeOut' }}
            >
              <Card className="h-full border-border/40 bg-card/50 backdrop-blur-md">
                <CardContent className="flex flex-col items-center gap-2 px-3 py-4 text-center">
                  <div className="grid size-10 place-items-center rounded-xl bg-background/60 ring-1 ring-border/40">
                    {f.icon}
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold leading-tight">{f.title}</p>
                    <p className="text-[10px] leading-tight text-muted-foreground">{f.desc}</p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </motion.div>

        {/* Hint */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.7, delay: 0.9 }}
          className="mt-10 text-[11px] text-muted-foreground/70"
        >
          {t('intro.hint')}
        </motion.p>
      </div>
    </motion.div>
  );
}
