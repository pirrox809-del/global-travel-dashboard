/**
 * scripts/export-static-data.ts — Static Data Layer exporter.
 *
 * Pre-bakes the whole dashboard as static JSON served from the CDN:
 *
 *   public/data/countries-lite.json   light list (~250 countries) + es/fr/it names
 *   public/data/countries/{CC}.json   full per-country payload — EXACTLY the
 *                                     AggregatedCountry shape returned by
 *                                     /api/countries/[code], so the UI needs
 *                                     zero changes. Extra meta markers:
 *                                     meta.fromStatic=true, meta.contentLanguage,
 *                                     meta.contentStale.
 *   public/data/meta.json             manifest of this export run
 *
 * Sources merged (field-level, local DB wins where present):
 *   1. dr5hn/countries-states-cities-database  names, es/fr/it translations,
 *      coords, IANA timezones, emoji flag, currency
 *   2. wealthly/sdata-countries                capital, population, area
 *      (NOTE: dist/data.json ships a UTF-8 BOM — stripped below)
 *   3. local SQLite DB (Prisma)               AI briefs, foods, POIs, prices
 *
 * Flags:
 *   --live   also query the live APIs (weather, FX, advisories, economy,
 *            earthquakes, photos) and bake the dynamic section. 16 parallel
 *            workers; every source fails soft (an error object is baked in,
 *            exactly like the runtime aggregator does).
 *   (none)   bake the static section only — dynamic gets error stubs.
 *
 * Usage:
 *   bun run scripts/export-static-data.ts          # static only
 *   bun run scripts/export-static-data.ts --live   # static + live dynamic
 *
 * Run locally, or from the "Sync country data" GitHub Actions workflow
 * (nightly cron + manual dispatch), which commits public/data afterwards.
 */
import fs from 'fs';
import path from 'path';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { getWeather, describeWeatherCode } from '@/lib/external/open-meteo';
import { convertCurrency } from '@/lib/external/frankfurter';
import { getAdvisory } from '@/lib/external/travel-advisory';
import { getCountryPhotos } from '@/lib/external/wikipedia-images';
import { getEconomyData } from '@/lib/external/worldbank';
import { getEarthquakeData } from '@/lib/external/usgs';
import type { AggregatedCountry, CountryDynamic, CountryStatic } from '@/lib/types';

// ─────────────────────────────────────────────────────────────────────────────
// Config
// ─────────────────────────────────────────────────────────────────────────────
const DATA_DIR = path.join(process.cwd(), 'public', 'data');
const COUNTRY_DIR = path.join(DATA_DIR, 'countries');
const DR5HN_URL =
  'https://raw.githubusercontent.com/dr5hn/countries-states-cities-database/master/json/countries.json';
const SDATA_URL =
  'https://raw.githubusercontent.com/wealthly/sdata-countries/main/dist/data.json';
const LIVE = process.argv.includes('--live');
const CONCURRENCY = 16;

// ── Raw dataset shapes (only the fields we actually use) ─────────────────────
interface Dr5hnEntry {
  iso2?: string;
  iso3?: string | null;
  name?: string;
  capital?: string | null;
  currency?: string | null;
  currency_name?: string | null;
  currency_symbol?: string | null;
  region?: string | null;
  subregion?: string | null;
  timezones?: unknown;
  translations?: Record<string, string> | null;
  latitude?: unknown;
  longitude?: unknown;
  area_sq_km?: unknown;
  population?: unknown;
  emoji?: string | null;
}

interface SdataEntry {
  alpha2Code?: string;
  alpha3Code?: string | null;
  shortName?: string | null;
  officialName?: string | null;
  capital?: string | null;
  region?: string | null;
  subregion?: string | null;
  callingCodes?: string[];
  timeZones?: string[];
  latLong?: number[] | null;
  area?: number | null;
  population?: number | null;
}

// ── Prisma row with relations (same include as the runtime aggregator) ──────
const countryInclude = { content: true, foods: true, pois: true, priceEstimate: true } as const;
type DbCountry = Prisma.CountryGetPayload<{ include: typeof countryInclude }>;

// ── Baked payload = AggregatedCountry + static-layer markers ────────────────
type BakedPayload = Omit<AggregatedCountry, 'meta'> & {
  meta: AggregatedCountry['meta'] & {
    fromStatic: boolean;
    contentLanguage: string | null;
    contentStale: boolean;
  };
};

/** Light list item: CountryListItem + translated names (es/fr/it). */
interface LiteItem {
  code: string;
  name: string;
  region: string | null;
  capital: string | null;
  flagEmoji: string | null;
  flagUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  names: { es: string; fr: string; it: string };
}

// ─────────────────────────────────────────────────────────────────────────────
// Small helpers
// ─────────────────────────────────────────────────────────────────────────────
async function fetchText(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to download ${url} — HTTP ${res.status}`);
  return res.text();
}

/** wealthly/sdata-countries dist/data.json starts with a UTF-8 BOM. */
function stripBom(text: string): string {
  return text.replace(/^\uFEFF/, '');
}

function writeJson(file: string, data: unknown): void {
  fs.writeFileSync(file, JSON.stringify(data));
}

/** Simple worker pool. */
async function runPool<T>(items: T[], concurrency: number, worker: (item: T) => Promise<void>): Promise<void> {
  let index = 0;
  const size = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (index < items.length) {
        const item = items[index++];
        await worker(item);
      }
    }),
  );
}

function toNumber(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

// ── JSON-column parsers — identical to src/lib/aggregate.ts ──────────────────
function parseLanguages(json: string | null): { code: string; name: string }[] {
  if (!json) return [];
  try {
    const map = JSON.parse(json) as Record<string, string>;
    return Object.entries(map).map(([code, name]) => ({ code, name }));
  } catch {
    return [];
  }
}

function parseCurrencies(json: string | null): { code: string; name: string; symbol: string | null }[] {
  if (!json) return [];
  try {
    const map = JSON.parse(json) as Record<string, { name: string; symbol?: string }>;
    return Object.entries(map).map(([code, v]) => ({ code, name: v.name, symbol: v.symbol ?? null }));
  } catch {
    return [];
  }
}

function parseStringArray(json: string | null): string[] {
  if (!json) return [];
  try {
    const arr = JSON.parse(json);
    return Array.isArray(arr) ? (arr as string[]) : [];
  } catch {
    return [];
  }
}

function safeParseJson(json: string | null): unknown {
  if (!json) return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** dr5hn timezones may be strings or objects ({zoneName, ...}) — take IANA names. */
function extractTimezones(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const tz of raw) {
    if (typeof tz === 'string') {
      out.push(tz);
    } else if (tz && typeof tz === 'object') {
      const zone = (tz as Record<string, unknown>).zoneName;
      if (typeof zone === 'string') out.push(zone);
    }
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// Static section (DB + 2 datasets, field-level merge)
// ─────────────────────────────────────────────────────────────────────────────
function toContentDto(c: DbCountry['content']): CountryStatic['content'] {
  if (!c) return null;
  return {
    overview: c.overview,
    culture: c.culture,
    unwrittenRules: c.unwrittenRules,
    safetyBrief: c.safetyBrief,
    emergencyNumbers: safeParseJson(c.emergencyNumbersJson) as { police: string; ambulance: string; fire: string; general?: string } | null,
    crimeBrief: c.crimeBrief,
    dangerousAnimals: safeParseJson(c.dangerousAnimalsJson) as { name: string; description: string }[] | null,
    qualityOfLife: c.qualityOfLife,
    taxes: safeParseJson(c.taxesJson) as { vatRate: string; corporateTax: string; incomeTax: string; notes: string } | null,
    clothingAdvice: c.clothingAdvice,
    internetQuality: c.internetQuality,
    naturalDisasterRisk: c.naturalDisasterRisk,
    tvChannels: safeParseJson(c.tvChannelsJson) as { name: string; type: string }[] | null,
    famousPeople: safeParseJson(c.famousPeopleJson) as { name: string; profession: string }[] | null,
    tagline: c.tagline,
    bestTimeToVisit: c.bestTimeToVisit,
  };
}

/**
 * Merge one country: the DB row (REST-Countries metadata + AI content) is the
 * base; sdata fills capital/population/area gaps; dr5hn fills names/coords/
 * timezones/emoji/currency gaps. Countries present only in the datasets are
 * still emitted (content/foods/pois simply null/empty).
 */
function buildCountryStatic(row: DbCountry | null, s: SdataEntry | null, d: Dr5hnEntry | null): CountryStatic | null {
  if (!row && !s && !d) return null;
  const code = (row?.code ?? d?.iso2 ?? s?.alpha2Code ?? '').toUpperCase();
  if (code.length !== 2) return null;

  const currencies = row
    ? parseCurrencies(row.currenciesJson)
    : d?.currency
      ? [{ code: d.currency, name: d.currency_name ?? d.currency, symbol: d.currency_symbol ?? null }]
      : [];
  const callingCodes = row
    ? parseStringArray(row.callingCodesJson)
    : s?.callingCodes
      ? s.callingCodes.map((c) => (c.startsWith('+') ? c : `+${c}`))
      : [];
  const timezones = row
    ? parseStringArray(row.timezonesJson)
    : d
      ? extractTimezones(d.timezones)
      : (s?.timeZones ?? []);

  const latLong = s?.latLong ?? null;
  const latitude = row?.latitude ?? toNumber(d?.latitude) ?? (latLong?.[0] ?? null);
  const longitude = row?.longitude ?? toNumber(d?.longitude) ?? (latLong?.[1] ?? null);
  const area = row?.area ?? s?.area ?? toNumber(d?.area_sq_km);
  const populationSource = row?.population != null ? row.population.toString() : (s?.population ?? toNumber(d?.population));
  const population = populationSource != null ? String(populationSource) : null;

  return {
    code,
    code3: row?.code3 ?? s?.alpha3Code ?? d?.iso3 ?? null,
    name: row?.name ?? d?.name ?? s?.shortName ?? code,
    officialName: row?.officialName ?? s?.officialName ?? null,
    capital: row?.capital ?? s?.capital ?? d?.capital ?? null,
    region: row?.region ?? s?.region ?? d?.region ?? null,
    subregion: row?.subregion ?? s?.subregion ?? d?.subregion ?? null,
    independent: row?.independent ?? null,
    unMember: row?.unMember ?? null,
    languages: row ? parseLanguages(row.languagesJson) : [],
    currencies,
    callingCodes,
    timezones,
    latitude,
    longitude,
    area,
    population,
    flagEmoji: row?.flagEmoji ?? d?.emoji ?? null,
    flagUrl: row?.flagUrl ?? null,
    content: toContentDto(row?.content ?? null),
    foods: (row?.foods ?? []).map((f) => ({ id: f.id, name: f.name, description: f.description, category: f.category })),
    pois: (row?.pois ?? []).map((p) => ({ id: p.id, name: p.name, description: p.description, category: p.category, city: p.city })),
    priceEstimate: row?.priceEstimate
      ? {
          budgetHotelEur: row.priceEstimate.budgetHotelEur,
          midHotelEur: row.priceEstimate.midHotelEur,
          luxuryHotelEur: row.priceEstimate.luxuryHotelEur,
          flightFromEuEur: row.priceEstimate.flightFromEuEur,
          mealBudgetEur: row.priceEstimate.mealBudgetEur,
          mealMidEur: row.priceEstimate.mealMidEur,
          notes: row.priceEstimate.notes,
        }
      : null,
  };
}

function buildLiteItem(d: Dr5hnEntry | null, st: CountryStatic): LiteItem {
  const tr = d?.translations ?? null;
  return {
    code: st.code,
    name: st.name,
    region: st.region,
    capital: st.capital,
    flagEmoji: st.flagEmoji,
    flagUrl: st.flagUrl,
    latitude: st.latitude,
    longitude: st.longitude,
    names: {
      es: tr?.es || st.name,
      fr: tr?.fr || st.name,
      it: tr?.it || st.name,
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Dynamic section (live APIs) — mirrors src/lib/aggregate.ts normalization
// ─────────────────────────────────────────────────────────────────────────────
function stubDynamic(): CountryDynamic {
  const reason = 'Not baked — re-run with --live (the nightly "Sync country data" workflow does exactly that)';
  return {
    weather: { error: reason },
    exchange: { error: reason, currency: null },
    advisory: { source: 'error', error: reason },
    photos: { error: reason },
    economy: { error: reason },
    earthquakes: { error: reason },
  };
}

async function buildDynamic(c: CountryStatic): Promise<CountryDynamic> {
  const primaryCurrency = c.currencies[0]?.code ?? null;

  const [weatherRes, exchangeRes, advisoryRes, photosRes, economyRes, quakeRes] = await Promise.allSettled([
    c.latitude != null && c.longitude != null
      ? getWeather(c.latitude, c.longitude)
      : Promise.reject(new Error('No coordinates for country')),
    primaryCurrency ? convertCurrency(primaryCurrency) : Promise.reject(new Error('No currency code')),
    getAdvisory(c.code),
    getCountryPhotos(c.name, c.capital, c.pois),
    getEconomyData(c.code3),
    getEarthquakeData(c.latitude, c.longitude),
  ]);

  const weather: CountryDynamic['weather'] =
    weatherRes.status === 'fulfilled' && weatherRes.value
      ? {
          temperature: weatherRes.value.current.temperature,
          apparentTemperature: weatherRes.value.current.apparentTemperature,
          windspeed: weatherRes.value.current.windspeed,
          weatherCode: weatherRes.value.current.weatherCode,
          weatherLabel: describeWeatherCode(weatherRes.value.current.weatherCode).label,
          weatherEmoji: describeWeatherCode(weatherRes.value.current.weatherCode).emoji,
          isDay: weatherRes.value.current.isDay,
          time: weatherRes.value.current.time,
          units: weatherRes.value.units,
          hourly: weatherRes.value.hourly,
          daily: weatherRes.value.daily,
        }
      : { error: weatherRes.status === 'rejected' ? String(weatherRes.reason?.message ?? weatherRes.reason) : 'No coordinates' };

  const exchange: CountryDynamic['exchange'] =
    exchangeRes.status === 'fulfilled' && exchangeRes.value
      ? {
          currency: primaryCurrency ?? '—',
          perEur: exchangeRes.value.perEur,
          perUsd: exchangeRes.value.perUsd,
          perGbp: exchangeRes.value.perGbp,
          date: exchangeRes.value.date,
        }
      : {
          error:
            exchangeRes.status === 'rejected'
              ? String(exchangeRes.reason?.message ?? exchangeRes.reason)
              : primaryCurrency
                ? 'not on ECB list'
                : 'No currency code',
          currency: primaryCurrency,
        };

  const advisory: CountryDynamic['advisory'] =
    advisoryRes.status === 'fulfilled' && advisoryRes.value
      ? {
          source: 'us-state-dept',
          level: advisoryRes.value.level,
          levelName: advisoryRes.value.levelName,
          message: advisoryRes.value.message,
          updatedAt: advisoryRes.value.updatedAt,
        }
      : c.content?.safetyBrief
        ? { source: 'ai-brief', brief: c.content.safetyBrief }
        : {
            source: 'error',
            error: advisoryRes.status === 'rejected' ? String(advisoryRes.reason?.message ?? advisoryRes.reason) : 'No advisory',
          };

  const photos: CountryDynamic['photos'] =
    photosRes.status === 'fulfilled' && photosRes.value && photosRes.value.length > 0
      ? photosRes.value
      : { error: photosRes.status === 'rejected' ? String(photosRes.reason?.message ?? photosRes.reason) : 'No photos found' };

  const economy: CountryDynamic['economy'] =
    economyRes.status === 'fulfilled' && economyRes.value
      ? {
          gdpUsd: economyRes.value.gdpUsd,
          gdpPerCapitaUsd: economyRes.value.gdpPerCapitaUsd,
          gdpYear: economyRes.value.gdpYear,
          inflationRate: economyRes.value.inflationRate,
          unemploymentRate: economyRes.value.unemploymentRate,
        }
      : { error: economyRes.status === 'rejected' ? String(economyRes.reason?.message ?? economyRes.reason) : 'No economic data' };

  const earthquakes: CountryDynamic['earthquakes'] =
    quakeRes.status === 'fulfilled' && quakeRes.value
      ? {
          recentCount: quakeRes.value.recentCount,
          largestMagnitude: quakeRes.value.largestMagnitude,
          largestEvent: quakeRes.value.largestEvent,
          mostRecent: quakeRes.value.mostRecent,
          notableEvents: quakeRes.value.notableEvents,
        }
      : { error: quakeRes.status === 'rejected' ? String(quakeRes.reason?.message ?? quakeRes.reason) : 'No seismic data' };

  return { weather, exchange, advisory, photos, economy, earthquakes };
}

// ─────────────────────────────────────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────────────────────────────────────
async function main() {
  const startedAt = Date.now();
  console.log(`[export] starting — live=${LIVE} concurrency=${LIVE ? CONCURRENCY : 1}`);
  fs.mkdirSync(COUNTRY_DIR, { recursive: true });

  // 1. Download the two datasets (sdata ships a UTF-8 BOM — strip it).
  const [dr5hnText, sdataText] = await Promise.all([fetchText(DR5HN_URL), fetchText(SDATA_URL)]);
  const dr5hn = JSON.parse(dr5hnText) as Dr5hnEntry[];
  const sdata = JSON.parse(stripBom(sdataText)) as SdataEntry[];
  console.log(`[export] datasets — dr5hn=${dr5hn.length} sdata=${sdata.length}`);

  const dr5hnByCode = new Map(dr5hn.filter((e) => e.iso2).map((e) => [e.iso2!.toUpperCase(), e]));
  const sdataByCode = new Map(sdata.filter((e) => e.alpha2Code).map((e) => [e.alpha2Code!.toUpperCase(), e]));

  // 2. Local DB (AI briefs, foods, POIs, prices).
  const rows = await db.country.findMany({ include: countryInclude });
  const rowsByCode = new Map(rows.map((r) => [r.code, r]));
  console.log(`[export] DB countries=${rows.length} (with AI content=${rows.filter((r) => r.content).length})`);

  // 3. Union of all codes across the three sources.
  const codes = new Set<string>([...rowsByCode.keys(), ...dr5hnByCode.keys(), ...sdataByCode.keys()]);
  console.log(`[export] merged universe: ${codes.size} countries`);

  // 4. Light list + per-country statics.
  const lite: LiteItem[] = [];
  const statics: { code: string; static: CountryStatic; contentLanguage: string | null; contentStale: boolean }[] = [];
  for (const code of codes) {
    const row = rowsByCode.get(code) ?? null;
    const s = sdataByCode.get(code) ?? null;
    const d = dr5hnByCode.get(code) ?? null;
    const st = buildCountryStatic(row, s, d);
    if (!st) continue;
    // Mirrors loadStatic()'s staleness heuristic in aggregate.ts: content
    // generated before the extended fields (internetQuality etc.) existed.
    const content = row?.content ?? null;
    statics.push({
      code,
      static: st,
      contentLanguage: content?.contentLanguage ?? null,
      contentStale: !content || content.internetQuality == null,
    });
    lite.push(buildLiteItem(d, st));
  }
  lite.sort((a, b) => (a.region ?? 'zz').localeCompare(b.region ?? 'zz') || a.name.localeCompare(b.name));
  writeJson(path.join(DATA_DIR, 'countries-lite.json'), {
    generatedAt: new Date().toISOString(),
    count: lite.length,
    countries: lite,
  });
  console.log(`[export] wrote countries-lite.json (${lite.length} countries)`);

  // 5. Per-country full payloads (live APIs when --live, 16 workers).
  let done = 0;
  const failed: string[] = [];
  await runPool(statics, LIVE ? CONCURRENCY : 1, async (entry) => {
    try {
      const dynamic = LIVE ? await buildDynamic(entry.static) : stubDynamic();
      const payload: BakedPayload = {
        country: entry.static,
        dynamic,
        meta: {
          generatedAt: new Date().toISOString(),
          cache: { hits: 0, misses: 0, hitRate: 0, size: 0 },
          sources: { weather: 'open-meteo', exchange: 'frankfurter-ecb', advisory: 'us-state-dept' },
          staticContentGenerated: false,
          contentGenerating: false,
          fromStatic: true,
          contentLanguage: entry.contentLanguage,
          contentStale: entry.contentStale,
        },
      };
      writeJson(path.join(COUNTRY_DIR, `${entry.code}.json`), payload);
      done++;
    } catch (err) {
      failed.push(entry.code);
      console.error(`[export] FAILED ${entry.code}:`, (err as Error).message);
    }
    if (done > 0 && done % 25 === 0) console.log(`[export] ${done}/${statics.length} countries baked`);
  });

  // 6. Drop stale per-country files that left the universe.
  const codeSet = new Set(statics.map((e) => e.code));
  for (const f of fs.readdirSync(COUNTRY_DIR)) {
    if (f.endsWith('.json') && !codeSet.has(f.slice(0, -'.json'.length))) {
      fs.unlinkSync(path.join(COUNTRY_DIR, f));
      console.log(`[export] removed stale ${f}`);
    }
  }

  // 7. Manifest for humans/debugging.
  writeJson(path.join(DATA_DIR, 'meta.json'), {
    generatedAt: new Date().toISOString(),
    live: LIVE,
    countries: statics.length,
    liteCount: lite.length,
    withContent: statics.filter((e) => e.static.content).length,
    failed,
  });

  const secs = ((Date.now() - startedAt) / 1000).toFixed(0);
  console.log(
    `[export] DONE in ${secs}s — ${done} payloads, ${lite.length} lite items, ` +
      `${failed.length} failures${failed.length ? ` (${failed.slice(0, 10).join(',')}${failed.length > 10 ? '…' : ''})` : ''}`,
  );
  await db.$disconnect();
}

main().catch((e) => {
  console.error('[export] fatal:', e);
  process.exit(1);
});
