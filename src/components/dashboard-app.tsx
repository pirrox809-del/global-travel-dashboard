'use client';

import { Suspense, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { BookUser, CalendarDays, Dices, Gamepad2, Globe2, Medal, Sparkles, Star, Swords, Trophy } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { SunMoonThemeToggle } from '@/components/ui/sun-moon-theme-toggle';
import { LanguageSwitcher } from '@/components/language-switcher';
import { NeuralNoise } from '@/components/ui/neural-noise';
import { AirplaneCursor } from '@/components/ui/airplane-cursor';
import { IntroScreen } from '@/components/intro-screen';
import { DashboardSkeleton } from '@/components/dashboard/skeletons';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { recordVisit } from '@/lib/passport';
import { useT, useLanguage } from '@/components/language-provider';
import { useFavorites } from '@/components/favorites-provider';
import { useCountryList } from '@/hooks/use-country';
import HeroShutterText from '@/components/ui/hero-shutter-text';

/** Playground dialogs load on demand: each ships in its own async chunk,
 *  so the first paint (intro screen) has less JavaScript to parse and
 *  hydrate on phones. The chunk is fetched the first time a dialog opens.
 *  No visual change — a brief spinner shows inside the dialog while the
 *  chunk arrives. */
const GlobeQuiz = dynamic(
  () => import('@/components/playground/globe-quiz').then((m) => m.GlobeQuiz),
  { ssr: false, loading: () => <DialogLoader /> },
);
const CountryDuel = dynamic(
  () => import('@/components/playground/country-duel').then((m) => m.CountryDuel),
  { ssr: false, loading: () => <DialogLoader /> },
);
const DailyChallenge = dynamic(
  () => import('@/components/playground/daily-challenge').then((m) => m.DailyChallenge),
  { ssr: false, loading: () => <DialogLoader /> },
);
const WorldRecords = dynamic(
  () => import('@/components/playground/world-records').then((m) => m.WorldRecords),
  { ssr: false, loading: () => <DialogLoader /> },
);
const Passport = dynamic(
  () => import('@/components/playground/passport-card').then((m) => m.Passport),
  { ssr: false, loading: () => <DialogLoader /> },
);

/**
 * Post-intro surfaces load on demand.
 *
 * The intro screen is what every first visit actually shows, so the
 * dashboard, the country selector, the chat and the guardian must not
 * ship in the first bundle: statically importing them used to drag the
 * whole dashboard (three.js globe, photo carousel, AI chat input, ...)
 * into the initial ~1.25 MB of JS. They now load as separate chunks the
 * moment the user enters, and `preloadPostIntro()` (called from an idle
 * callback while the intro is on screen) fetches them in the background
 * so "Get started" still feels instant. No UI change: `Dashboard`
 * keeps its skeleton, the selector keeps its exact bar, and the chat /
 * guardian render nothing until their chunk arrives.
 */
const Dashboard = dynamic(
  () => import('@/components/dashboard/dashboard').then((m) => m.Dashboard),
  { ssr: false, loading: () => <DashboardSkeleton /> },
);
const CountrySelector = dynamic(
  () => import('@/components/country-selector').then((m) => m.CountrySelector),
  { ssr: false },
);
const TravelGuardianButton = dynamic(
  () =>
    import('@/components/travel-guardian').then((m) => m.TravelGuardianButton),
  { ssr: false },
);
const TravelAIChat = dynamic(
  () => import('@/components/travel-ai-chat').then((m) => m.TravelAIChat),
  { ssr: false },
);
// The empty-state globe (cobe) also loads on demand — its canvas fades
// in over 1.2s anyway, so nothing visible changes.
const GlobeCdn = dynamic(
  () => import('@/components/ui/cobe-globe-cdn').then((m) => m.GlobeCdn),
  { ssr: false },
);

/** Fire-and-forget background fetch of the post-intro chunks (idle time). */
function preloadPostIntro() {
  void import('@/components/dashboard/dashboard');
  void import('@/components/country-selector');
  void import('@/components/travel-guardian');
  void import('@/components/travel-ai-chat');
}

/** Spinner shown inside a dialog while its async chunk loads. */
function DialogLoader() {
  return (
    <div className="flex h-48 items-center justify-center">
      <div className="relative h-10 w-10">
        <div className="absolute inset-0 animate-ping rounded-full bg-amber-400/30" />
        <div className="absolute inset-2 animate-pulse rounded-full bg-amber-500/50" />
      </div>
    </div>
  );
}

/** Quick-pick shortcuts shown on the empty state. */
const FEATURED = [
  { code: 'FR', name: 'France' },
  { code: 'JP', name: 'Japan' },
  { code: 'BR', name: 'Brazil' },
  { code: 'EG', name: 'Egypt' },
  { code: 'NZ', name: 'New Zealand' },
  { code: 'NO', name: 'Norway' },
];

/** sessionStorage key: once the user has entered, skip the intro for the
 *  rest of the session (but show it again on a fresh session/new tab). */
const ENTERED_KEY = 'gtd-entered';

export function DashboardApp() {
  return (
    <Suspense fallback={null}>
      <DashboardAppInner />
    </Suspense>
  );
}

function DashboardAppInner() {
  const params = useSearchParams();
  const t = useT();
  const initialCountry = params.get('c')?.toUpperCase() ?? null;
  const [selected, setSelected] = useState<string | null>(initialCountry);

  // Intro gate: show the landing screen on the first visit of a session,
  // UNLESS the URL already carries a country (?c=XX) — deep-links skip the
  // intro — OR the user has already entered this session (sessionStorage).
  // We compute the initial value lazily (no setState-in-effect) by reading
  // sessionStorage during useState initialization.
  const [entered, setEntered] = useState<boolean>(() => {
    if (initialCountry) return true; // deep-link → straight to dashboard
    if (typeof window === 'undefined') return false;
    try {
      return sessionStorage.getItem(ENTERED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const handleEnter = () => {
    setEntered(true);
    try {
      sessionStorage.setItem(ENTERED_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  // Warm the post-intro chunks in the background while the intro is on
  // screen, so tapping "Get started" feels instant. Scheduled on idle
  // (requestIdleCallback, 3s-capped fallback timer) so it never competes
  // with the first paint, the globe or the photo strip.
  useEffect(() => {
    if (entered) return;
    const ric = (
      window as unknown as {
        requestIdleCallback?: (
          cb: () => void,
          opts?: { timeout: number },
        ) => number;
        cancelIdleCallback?: (id: number) => void;
      }
    ).requestIdleCallback;
    if (ric) {
      const id = ric(preloadPostIntro, { timeout: 3000 });
      const cancel = (
        window as unknown as { cancelIdleCallback?: (id: number) => void }
      ).cancelIdleCallback;
      return () => cancel?.(id);
    }
    const timer = setTimeout(preloadPostIntro, 1200);
    return () => clearTimeout(timer);
  }, [entered]);

  // Keep URL in sync with selection (shareable links).
  useEffect(() => {
    const url = new URL(window.location.href);
    if (selected) url.searchParams.set('c', selected);
    else url.searchParams.delete('c');
    window.history.replaceState(null, '', url.toString());
  }, [selected]);

  // React to back/forward navigation.
  useEffect(() => {
    const onPop = () => {
      const p = new URLSearchParams(window.location.search);
      setSelected(p.get('c')?.toUpperCase() ?? null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // 🛂 Passport — stamp every visited country. localStorage only:
  // no network, no API, survives across sessions in the same browser.
  useEffect(() => {
    if (selected) recordVisit(selected);
  }, [selected]);

  return (
    <div className="relative flex min-h-dvh flex-col">
      {/* Ambient animated backdrop — warm amber neural-noise shader.
          Rendered once at the root so it persists across the intro→dashboard
          transition (no shader restart flicker). */}
      <NeuralNoise color={[0.95, 0.5, 0.18]} opacity={0.55} speed={0.0008} />

      {/* Custom airplane cursor — replaces the default OS arrow cursor
          with a small amber airplane that follows the pointer and
          rotates to face the direction of movement. */}
      <AirplaneCursor />

      <AnimatePresence mode="wait">
        {!entered ? (
          <IntroScreen key="intro" onEnter={handleEnter} />
        ) : (
          <motion.div
            key="app"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5 }}
            className="relative z-10 flex min-h-dvh flex-col"
          >
        {/* Sticky header — refined glass. pt-safe lifts the bar's content
            below the status bar in edge-to-edge (no-op in browser tabs). */}
        <header className="pt-safe sticky top-0 z-40 border-b border-border/40 bg-background/60 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-2.5">
              <div className="leading-tight">
                <h1 className="text-base font-bold tracking-tight sm:text-lg">{t('app.title')}</h1>
                <p className="hidden text-[11px] text-muted-foreground sm:block">
                  {t('app.subtitle')}
                </p>
              </div>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <Badge variant="secondary" className="hidden md:flex gap-1.5 bg-background/50 backdrop-blur">
                <Sparkles className="size-3 text-amber-500" />
                {t('app.aiCurated')}
              </Badge>
              <TravelGuardianButton />
              <LanguageSwitcher />
              <SunMoonThemeToggle size={36} />
            </div>
          </div>
        </header>

        {/* Selector bar */}
        <div style={{ top: 'calc(57px + env(safe-area-inset-top, 0px))' }} className="sticky z-30 border-b border-border/40 bg-background/50 backdrop-blur-md">
          <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
            <CountrySelector value={selected} onChange={setSelected} />
          </div>
        </div>

        {/* Main content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {selected ? (
            <Dashboard key={selected} code={selected} />
          ) : (
            <EmptyState onPick={setSelected} />
          )}
        </main>

        {/* Sticky footer — refined glass */}
        <footer className="pb-safe mt-auto border-t border-border/40 bg-background/50 backdrop-blur-md">
          <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Globe2 className="size-3.5" />
                  {t('footer.sources')}
                </span>
                <a className="hover:text-foreground hover:underline transition-colors" href="https://github.com/mledoze/countries" target="_blank" rel="noreferrer">mledoze/countries</a>
                <a className="hover:text-foreground hover:underline transition-colors" href="https://open-meteo.com" target="_blank" rel="noreferrer">Open-Meteo</a>
                <a className="hover:text-foreground hover:underline transition-colors" href="https://frankfurter.dev" target="_blank" rel="noreferrer">Frankfurter · ECB</a>
                <a className="hover:text-foreground hover:underline transition-colors" href="https://traveladvisory.state.gov" target="_blank" rel="noreferrer">US State Dept</a>
              </div>
              <p className="text-[11px] text-muted-foreground/80">
                {t('footer.disclaimer')}
              </p>
            </div>
          </div>
        </footer>

        {/* Travel AI — floating chatbot (bottom-right) */}
        <TravelAIChat />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function EmptyState({ onPick }: { onPick: (code: string) => void }) {
  const t = useT();
  const { data: listData } = useCountryList();
  const [quizOpen, setQuizOpen] = useState(false);
  const [duelOpen, setDuelOpen] = useState(false);
  const [dailyOpen, setDailyOpen] = useState(false);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [passportOpen, setPassportOpen] = useState(false);
  const [rolling, setRolling] = useState(false);

  // Teleport + close any open play dialog (records / passport tiles).
  const visitFromDialog = (code: string) => {
    setRecordsOpen(false);
    setPassportOpen(false);
    onPick(code);
  };

  // 🎲 Surprise me — spin for ~0.65s, then teleport to a random country.
  const surprise = () => {
    const list = listData?.countries ?? [];
    if (list.length === 0 || rolling) return;
    setRolling(true);
    setTimeout(() => {
      const pick = list[Math.floor(Math.random() * list.length)];
      onPick(pick.code);
      setRolling(false);
    }, 650);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className="relative mx-auto flex min-h-[calc(100dvh-220px)] max-w-2xl flex-col items-center justify-center py-10 text-center"
    >
      {/* Interactive 3D globe (cobe) — CDN markers + arcs */}
      <motion.div
        initial={{ opacity: 0, scale: 0.85 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
        className="relative mb-8 h-64 w-64 sm:h-80 sm:w-80"
      >
        <GlobeCdn />
      </motion.div>

      <Badge variant="outline" className="mb-4 gap-1.5 bg-background/60 backdrop-blur-md">
        <Sparkles className="size-3 text-amber-500" />
        {t('empty.badge')}
      </Badge>
      <HeroShutterText
        headingLevel={2}
        lines={[
          { text: t('empty.title1'), className: 'text-foreground' },
          { text: t('empty.title2'), className: 'text-muted-foreground' },
        ]}
        charClassName="text-[clamp(1.875rem,5vw,3rem)]"
        replayLabel={t('intro.replay')}
      />
      <p className="mt-4 max-w-md text-sm text-muted-foreground sm:text-base">
        {t('empty.body')}
      </p>
      {/* Favourites section — shows the user's starred countries first */}
      <FavoritesSection onPick={onPick} />
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        {FEATURED.map((f, i) => (
          <motion.div
            key={f.code}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.3 + i * 0.06, ease: 'easeOut' }}
          >
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPick(f.code)}
              className="gap-1.5 border-border/50 bg-background/50 backdrop-blur-md transition-all hover:border-foreground/30 hover:bg-foreground/5"
            >
              <Sparkles className="size-3 text-amber-500" />
              {f.name}
            </Button>
          </motion.div>
        ))}
      </div>
      <p className="mt-8 text-xs text-muted-foreground/80">
        {t('empty.hint')}
      </p>

      {/* Play & explore — surprise, quiz, duel, daily, records, passport */}
      <PlaySection
        onPick={onPick}
        onSurprise={surprise}
        rolling={rolling}
        onQuiz={() => setQuizOpen(true)}
        onDuel={() => setDuelOpen(true)}
        onDaily={() => setDailyOpen(true)}
        onRecords={() => setRecordsOpen(true)}
        onPassport={() => setPassportOpen(true)}
      />

      {/* Globe quiz dialog */}
      <Dialog open={quizOpen} onOpenChange={setQuizOpen}>
        <DialogContent className="max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Trophy className="size-4 text-amber-500" />
              {t('quiz.title')}
            </DialogTitle>
          </DialogHeader>
          <GlobeQuiz />
        </DialogContent>
      </Dialog>

      {/* Country duel dialog */}
      <Dialog open={duelOpen} onOpenChange={setDuelOpen}>
        <DialogContent className="max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Swords className="size-4 text-amber-500" />
              {t('duel.title')}
            </DialogTitle>
          </DialogHeader>
          <CountryDuel />
        </DialogContent>
      </Dialog>

      {/* Globe daily dialog */}
      <Dialog open={dailyOpen} onOpenChange={setDailyOpen}>
        <DialogContent className="max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="size-4 text-amber-500" />
              {t('daily.title')}
            </DialogTitle>
          </DialogHeader>
          <DailyChallenge onVisit={onPick} />
        </DialogContent>
      </Dialog>

      {/* World records dialog */}
      <Dialog open={recordsOpen} onOpenChange={setRecordsOpen}>
        <DialogContent className="max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Medal className="size-4 text-amber-500" />
              {t('records.title')}
            </DialogTitle>
          </DialogHeader>
          <WorldRecords onVisit={visitFromDialog} />
        </DialogContent>
      </Dialog>

      {/* Passport dialog */}
      <Dialog open={passportOpen} onOpenChange={setPassportOpen}>
        <DialogContent className="max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <BookUser className="size-4 text-amber-500" />
              {t('passport.title')}
            </DialogTitle>
          </DialogHeader>
          <Passport onVisit={visitFromDialog} />
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}

/** Play & explore — six cards: surprise / quiz / duel / daily / records / passport. */
function PlaySection({
  onSurprise,
  onQuiz,
  onDuel,
  onDaily,
  onRecords,
  onPassport,
  rolling,
}: {
  onSurprise: () => void;
  onQuiz: () => void;
  onDuel: () => void;
  onDaily: () => void;
  onRecords: () => void;
  onPassport: () => void;
  rolling: boolean;
}) {
  const t = useT();
  const cards = [
    { key: 'surprise', icon: Dices, label: t('play.surprise'), hint: t('play.surpriseHint'), onClick: onSurprise, spinning: rolling },
    { key: 'daily', icon: CalendarDays, label: t('play.daily'), hint: t('play.dailyHint'), onClick: onDaily, spinning: false },
    { key: 'quiz', icon: Trophy, label: t('play.quiz'), hint: t('play.quizHint'), onClick: onQuiz, spinning: false },
    { key: 'duel', icon: Swords, label: t('play.duel'), hint: t('play.duelHint'), onClick: onDuel, spinning: false },
    { key: 'records', icon: Medal, label: t('play.records'), hint: t('play.recordsHint'), onClick: onRecords, spinning: false },
    { key: 'passport', icon: BookUser, label: t('play.passport'), hint: t('play.passportHint'), onClick: onPassport, spinning: false },
  ];
  return (
    <div className="mt-10 w-full max-w-2xl">
      <span className="mb-3 flex items-center justify-center gap-1.5 text-xs font-medium uppercase tracking-wide text-amber-500/80">
        <Gamepad2 className="size-3.5" />
        {t('play.title')}
      </span>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {cards.map((card, i) => (
          <motion.button
            key={card.key}
            type="button"
            onClick={card.onClick}
            disabled={card.spinning}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.35 + i * 0.07, ease: 'easeOut' }}
            className="group flex flex-col items-center gap-1.5 rounded-2xl border border-border/50 bg-background/50 px-4 py-4 backdrop-blur-md transition-all hover:border-amber-500/40 hover:bg-amber-500/5 disabled:cursor-wait"
          >
            <card.icon
              className={`size-6 text-amber-500 transition-transform group-hover:scale-110 ${
                card.spinning ? 'animate-spin' : ''
              }`}
            />
            <span className="text-sm font-bold">{card.label}</span>
            <span className="text-center text-[11px] leading-snug text-muted-foreground">{card.hint}</span>
          </motion.button>
        ))}
      </div>
    </div>
  );
}

/** Favourites quick-pick section — shows the user's starred countries
 *  as buttons at the top of the empty state, before the featured picks.
 *  Skipped entirely when no favourites are set. */
function FavoritesSection({ onPick }: { onPick: (code: string) => void }) {
  const { favorites } = useFavorites();
  // Hooks must be called unconditionally (before any early returns).
  const { data } = useCountryList();

  if (favorites.length === 0) return null;
  if (!data) return null;

  // Look up the country data (flag + name) for each favourite.
  const favCountries = favorites
    .map((code) => data.countries.find((c) => c.code === code))
    .filter(Boolean) as { code: string; name: string; flagEmoji: string | null }[];

  if (favCountries.length === 0) return null;

  return (
    <div className="mt-6 flex flex-col items-center gap-2">
      <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-amber-500/80">
        <Star className="size-3.5 fill-amber-400 text-amber-400" />
        Favorites
      </span>
      <div className="flex flex-wrap justify-center gap-2">
        {favCountries.map((f, i) => (
          <motion.div
            key={f.code}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.2 + i * 0.05, ease: 'easeOut' }}
          >
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPick(f.code)}
              className="gap-1.5 border-amber-500/30 bg-amber-500/5 backdrop-blur-md transition-all hover:border-amber-500/50 hover:bg-amber-500/10"
            >
              <span>{f.flagEmoji ?? '🏳️'}</span>
              {f.name}
            </Button>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
