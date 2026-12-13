'use client';

import { useState } from 'react';
import { BellRing, BellOff, MapPin, Shield, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useT } from '@/components/language-provider';
import { useTravelGuardian } from '@/hooks/use-travel-guardian';
import { cn } from '@/lib/utils';

/**
 * Travel Guardian — header button + transparent opt-in modal.
 *
 * Discreet header button (shield icon, green dot when active). Clicking it
 * ALWAYS opens the informational modal first — no browser permission is
 * requested before "Turn on & allow permissions" is pressed. When already
 * active, the modal becomes the control panel (status, check now, test,
 * turn off). All copy comes from the app's i18n dictionaries (EN/ES/IT/FR).
 */
export function TravelGuardianButton() {
  const t = useT();
  const g = useTravelGuardian();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const onActivate = async () => {
    setBusy(true);
    try {
      const ok = await g.activate();
      if (ok) setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const statusLine = g.checking
    ? t('guardian.statusChecking')
    : g.currentCountry
      ? t('guardian.statusWatching', { country: g.currentCountry.name })
      : g.lastCountryName
        ? t('guardian.lastCountry', { country: g.lastCountryName })
        : t('guardian.statusUnknown');

  return (
    <>
      <Button
        variant="outline"
        size="icon"
        onClick={() => setOpen(true)}
        aria-label={t('guardian.button')}
        title={t('guardian.button')}
        className="relative size-9 rounded-full bg-background/50 backdrop-blur"
      >
        {g.enabled ? <ShieldCheck className="size-4 text-emerald-500" /> : <Shield className="size-4" />}
        {g.enabled && (
          <span className="absolute right-1 top-1 size-2 rounded-full bg-emerald-500 ring-2 ring-background" />
        )}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-emerald-500" />
              {t('guardian.title')}
            </DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-3 pt-1 text-left">
                <p>{t('guardian.what')}</p>
                <div>
                  <p className="font-medium text-foreground">{t('guardian.howTitle')}</p>
                  <p>{t('guardian.how')}</p>
                </div>
                <div>
                  <p className="font-medium text-foreground">{t('guardian.permTitle')}</p>
                  <p>{t('guardian.permBody')}</p>
                </div>
                <p className="text-xs">{t('guardian.offWhenever')}</p>
              </div>
            </DialogDescription>
          </DialogHeader>

          {/* Status (visible once touched; the modal stays honest before that) */}
          {(g.enabled || g.status !== 'idle' || g.errorKey || !g.supported) && (
            <div
              className={cn(
                'flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm',
                g.errorKey || !g.supported
                  ? 'border-destructive/40 bg-destructive/5 text-destructive'
                  : 'border-border/60 bg-muted/40',
              )}
              role={g.errorKey || !g.supported ? 'alert' : 'status'}
            >
              {g.errorKey ? (
                <span>{t(g.errorKey)}</span>
              ) : !g.supported ? (
                <span>{t('guardian.errUnsupported')}</span>
              ) : (
                <>
                  <MapPin className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                  <span>
                    <span className="font-medium">
                      {g.enabled ? t('guardian.statusActive') : t('guardian.statusOff')}
                    </span>
                    {' — '}
                    {statusLine}
                  </span>
                </>
              )}
            </div>
          )}

          <DialogFooter className="flex-col gap-2 sm:flex-col">
            {g.enabled ? (
              <>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => void g.checkNow()} disabled={g.checking} className="gap-1.5">
                    <MapPin className="size-3.5" />
                    {t('guardian.checkNow')}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => void g.sendTest()} className="gap-1.5">
                    <BellRing className="size-3.5" />
                    {t('guardian.test')}
                  </Button>
                </div>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    g.disable();
                    setOpen(false);
                  }}
                  className="gap-1.5"
                >
                  <BellOff className="size-3.5" />
                  {t('guardian.disable')}
                </Button>
              </>
            ) : (
              <>
                <Button onClick={() => void onActivate()} disabled={busy || !g.supported} className="w-full gap-1.5">
                  <ShieldCheck className="size-4" />
                  {t('guardian.activate')}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setOpen(false)} className="w-full">
                  {t('guardian.notNow')}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
