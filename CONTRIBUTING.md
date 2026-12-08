# Contributing to Global Travel Dashboard

First of all — **thank you**! 🌍 This project started as a fun way to learn web development, and every kind of contribution makes it better.

## Ways to help

- 🐛 **Bug reports** — open an issue using the bug template
- 💡 **Feature ideas** — open an issue using the feature template
- 🌐 **Translations** — the UI ships in EN / ES / IT / FR; new locales are welcome
- 🔧 **Code** — pick an open issue (look for `good first issue`), comment that you're on it, and open a pull request

## Running locally

See the [README quick start](README.md#running-locally) — it's four commands with [Bun](https://bun.sh) (or npm):

```bash
bun install
cp .env.example .env
bun run db:generate
bun run dev
```

The SQLite database (`db/custom.db`) ships pre-populated, so the site works immediately without an LLM key. Adding `ZAI_BASE_URL` + `ZAI_API_KEY` enables the AI chat.

## Ground rules

- **TypeScript strict** — no `any` escapes unless there's a very good reason
- **Conventional commits** — `feat:`, `fix:`, `docs:`, `chore:`… (e.g. `fix(data): correct inverted exchange-rate conversion`)
- Run `bun run lint` before opening a PR
- Keep PRs small: one feature or one fix per PR
- Be kind. Everyone was a beginner once.

## Project map

| Path | What lives there |
|---|---|
| `src/app/api/` | API routes (aggregate endpoint, cron refresh, chat) |
| `src/components/dashboard/` | Country dashboard sections |
| `src/components/playground/` | Globe quiz + country duel |
| `src/components/sw-register.tsx` | Service Worker registration (offline support) |
| `src/lib/external/` | External API clients (weather, FX, advisories…) |
| `src/lib/aggregate.ts` | The "one endpoint" that assembles a country page |
| `src/lib/country-data.ts` | Static-first fetchers (CDN → localStorage → API fallback chain) |
| `db/custom.db` | Pre-populated SQLite (250/250 AI briefs) |
| `scripts/export-static-data.ts` | Bakes all country payloads into `public/data/` (used by the nightly bot) |
| `scripts/` | Other maintenance scripts (brief pre-generation…) |
| `public/data/` | Pre-baked static JSON, refreshed nightly — don't edit by hand |
| `public/sw.js` | Service Worker (stale-while-revalidate for `/data/**`) |

## A note on the automated commits

Two bots work on this repository, and you'll see their commits appear on their own. Please don't fight them; they're the site's immune system. 🙂

- **Vercel Cron** (daily 03:00 UTC) refreshes the oldest AI briefs and commits the updated SQLite file: look for `chore(data): daily auto-refresh of country briefs [cron]`.
- **GitHub Actions** (nightly 04:30 UTC, "Sync country data" workflow) re-exports the static JSON for all 250 countries and commits it: look for `chore(data): refresh pre-baked country JSON (nightly sync)` from `github-actions[bot]`.

Both bots only touch data files — never source code — and both are documented in the [README automation section](README.md#automation-two-built-in-bots).
