'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchCountryDetail, fetchCountryList } from '@/lib/country-data';
import type {
  AggregatedCountry,
  CountryListItem,
} from '@/lib/types';
import { useLanguage } from '@/components/language-provider';
import type { Locale } from '@/lib/i18n';

/**
 * Fetch + cache the full country list (for the selector).
 *
 * STATIC-FIRST: reads the pre-baked /data/countries-lite.json from the CDN
 * (fast, edge-cached). Falls back to a 24h localStorage copy, then to the
 * original /api/countries route. The response shape is the exact same one
 * the API returns — no UI change needed.
 */
export function useCountryList() {
  return useQuery<{ countries: CountryListItem[]; synced: boolean; count: number }>({
    queryKey: ['countries', 'list'],
    queryFn: fetchCountryList,
    staleTime: 10 * 60 * 1000,
  });
}

/**
 * Fetch + cache the aggregated dashboard for one country.
 *
 * STATIC-FIRST: tries the pre-baked /data/countries/{CC}.json (CDN, fast);
 * falls back to a 24h localStorage copy, then to the original
 * /api/countries/{code}?lang= route. The static file is served only when it
 * was baked for the same language AND already contains the (non-stale) AI
 * content — otherwise the API path runs as before, so per-locale LLM
 * generation and the polling below behave exactly as before.
 *
 * AUTO-REFETCH: when the API returns `meta.contentGenerating === true`, it
 * means the LLM content is being generated in the background (fire-and-forget).
 * The first response arrives fast (~2-3s) with all the REAL dynamic data
 * (weather, economy, earthquakes, photos) but `country.content` is null.
 * We automatically refetch every 8s until `contentGenerating` becomes false
 * (meaning the LLM content is now ready in the DB).
 *
 * This gives the user instant access to real data while the AI-curated
 * content fills in after ~15-30s.
 */
export function useCountry(code: string | null) {
  const { locale } = useLanguage();
  const query = useQuery<AggregatedCountry>({
    queryKey: ['country', code, locale as Locale],
    enabled: !!code,
    queryFn: async () => fetchCountryDetail(code as string, locale),
    staleTime: 60 * 1000,
  });

  // Auto-refetch while LLM content is generating in the background.
  const contentGenerating = query.data?.meta?.contentGenerating === true;
  // `refetch` is referentially stable in TanStack Query v5 — using it as
  // the only dependency (instead of the whole `query` object) keeps the
  // interval from being torn down and recreated on every render.
  const refetch = query.refetch;
  useEffect(() => {
    if (!contentGenerating) return;
    // Poll every 8s until content is ready.
    const interval = setInterval(() => {
      refetch();
    }, 8000);
    return () => clearInterval(interval);
  }, [contentGenerating, refetch]);

  return query;
}
