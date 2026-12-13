# Changelog

All notable changes to this project are documented here. Dates are UTC.
The style is loosely based on [Keep a Changelog](https://keepachangelog.com).

## 2026-12-13 — Travel Guardian: opt-in country-change alerts

### Added
- **Travel Guardian** — optional, consent-first feature in the header (`src/components/travel-guardian.tsx`): a discreet shield button opens a transparent modal explaining what it does, how it works and the two permissions it needs (GPS + notifications). Nothing is requested before the user presses "Turn on & allow permissions".
- `src/lib/travel-guardian.ts` — local country lookup from coordinates (`tz-lookup` → IANA zone → `countries-and-timezones`, both already dependencies; coordinates never leave the device and are kept only in localStorage), plus a compact brief builder that reuses the existing live data (`fetchCountryDetail`: Open-Meteo weather codes 95/96/99 for storms, US State Dept advisory levels, ECB FX) and localized welcome-notification copy.
- `src/hooks/use-travel-guardian.ts` — guardian state machine: silent baseline on activation, `watchPosition` + ~60 s periodic recheck while the tab is visible, notification only on a real country change, "check now" and test-notification actions, one-tap disable.
- `guardian.*` UI strings in all four locales (EN/ES/IT/FR), including notification texts.

### Changed
- `public/sw.js` — added a `notificationclick` handler: clicking a guardian notification focuses the app (or opens it) on the detected country's dashboard (`/?c=CC`). Cache version bumped to `v2`.

## 2026-12-08 — Documentation pass + nightly sync bot

### Added
- **GitHub Actions workflow "Sync country data"** (`.github/workflows/sync-country-data.yml`): every night at 04:30 UTC it installs dependencies, runs `scripts/export-static-data.ts --live` (queries the real APIs for all 250 countries), and commits the refreshed JSON under `public/data/`. The push triggers an automatic Vercel redeploy. It can also be triggered manually at any time from the **Actions** tab.
- `CHANGELOG.md` (this file), a fully restructured `README.md` and an updated `CONTRIBUTING.md` with the automation guide.

## 2026-12-07 — Static data layer ([#6](https://github.com/pirrox809-del/global-travel-dashboard/pull/6))

### Added
- `scripts/export-static-data.ts` — Bun script that merges the dr5hn countries dataset, the wealthly capitals dataset (UTF-8 BOM aware) and the local Prisma database into `public/data/`:
  - `countries-lite.json` — lightweight list of ~250 countries with names in EN/ES/FR/IT
  - `countries/{CC}.json` — full per-country payload, shape-identical to the API response
  - `meta.json` — build metadata (version, timestamp, source hash)
  - `--live` also pre-bakes weather, FX rates, advisories, economy, earthquakes and photos (16 concurrent workers)
- `public/sw.js` + `src/components/sw-register.tsx` — Service Worker: stale-while-revalidate for `/data/**`, cache-first for hashed assets, network-first for pages, offline fallback.
- `src/lib/country-data.ts` — static-first fetchers with a 3-level fallback chain: **CDN static JSON → localStorage (24h TTL) → live API**. Payloads are shape-identical to `AggregatedCountry`, so the UI needed zero changes.
- `next.config.ts` — `Cache-Control: public, max-age=3600, stale-while-revalidate=604800` for `/data/**`.

### Changed
- `src/hooks/use-country.ts` now uses the static-first fetchers (same signatures).
- `src/app/layout.tsx` mounts the Service Worker registration.

## 2026-12-05 — Mobile lite mode ([#4](https://github.com/pirrox809-del/global-travel-dashboard/pull/4))

### Added
- Auto-detected lite mode on phones (touch + small screen): static neural-noise frame, `backdrop-filter` removed from sticky bars and glass cards, entrance animations skipped, shutter title reduced to an opacity-only reveal, cobe globe at 30 fps with doubled rotation step. Desktop keeps the full experience.

## 2026-12-03 — Performance overhaul ([#1](https://github.com/pirrox809-del/global-travel-dashboard/pull/1), [#2](https://github.com/pirrox809-del/global-travel-dashboard/pull/2))

### Fixed
- Critical `requestAnimationFrame` leak in the neural-noise background; throttled to 30 fps with a DPR cap.
- WebGL context leak in the country globe (MSAA off, pixel-ratio cap on touch devices).

### Changed
- three.js is lazy-imported and no longer part of the initial page bundle.
- Hero shutter title and slice sweeps are CSS keyframes (compositor-driven) instead of JS loops.
- Playground dialogs (quiz / duel / daily / records / passport) load as separate async chunks on first open.
- Cached `Intl.DateTimeFormat` per timezone; hourly min/max computed once per weather card; stable react-query refetch dependency; `content-visibility` for offscreen cards.

## 2026-11-24 — AI briefs for all 250 countries + daily rotation

### Added
- Pre-generated LLM briefs for **250/250 countries** (no exclusions), persisted in the committed SQLite database.
- Vercel Cron (daily 03:00 UTC) regenerates the 2 oldest briefs into a disposable copy and, with `GH_TOKEN` set, commits the refreshed database back to the repository — which triggers a redeploy. The whole dataset rotates every ~4 months.
