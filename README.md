<div align="center">

<img src="public/logo.svg" width="88" alt="Global Travel Dashboard logo" />

# Global Travel Dashboard

### 250 countries. One page. Zero cold starts.

**Live weather, exchange rates, travel advisories, earthquakes and World Bank economics — next to an AI-written guide (culture, food, places, prices) for every country on Earth.** Pick a country, spin the 3D globe, or let *Surprise me* choose for you.

[![Open the live demo](https://img.shields.io/badge/%F0%9F%8C%90_Open_the_live_demo-global--travel--dashboard.vercel.app-38B27D?style=for-the-badge)](https://global-travel-dashboard.vercel.app)

[![Next.js 16](https://img.shields.io/badge/Next.js_16-000000?style=flat&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![TypeScript 5](https://img.shields.io/badge/TypeScript_5-3178C6?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS_4-38BDF8?style=flat&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat&logo=prisma&logoColor=white)](https://www.prisma.io)
[![Sync country data](https://img.shields.io/github/actions/workflow/status/pirrox809-del/global-travel-dashboard/sync-country-data.yml?label=nightly%20sync&logo=githubactions&logoColor=2088FF)](https://github.com/pirrox809-del/global-travel-dashboard/actions/workflows/sync-country-data.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-38B27D?style=flat)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/pirrox809-del/global-travel-dashboard?style=flat&logo=github)](https://github.com/pirrox809-del/global-travel-dashboard/stargazers)

**[Features](#features) · [How it works](#how-it-works) · [The nightly bot](#automation-two-built-in-bots) · [Quick start](#running-locally) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Documentazione in italiano](#documentazione-in-italiano)**

<br />

<img src="public/og-image.png" alt="Global Travel Dashboard — the country dashboard with live data and AI guide" width="900" />

<br />

</div>

> [!TIP]
> **First visit feels instant — and every visit after that even more so.** Country payloads are pre-baked as static JSON and served from the CDN edge; a Service Worker keeps a copy on your device, so the dashboard opens even with a flaky connection. If the CDN copy is missing, the app silently falls back to localStorage, then to the live API. You never see an error — just the fastest path available.

## ✨ What's new

| Date | Update |
|---|---|
| **Dec 8, 2026** | 🤖 **Nightly sync bot on GitHub Actions** — "Sync country data" re-exports all 250 country payloads from the real APIs every night (04:30 UTC) and commits them to the repo. Runs on its own, and can be triggered manually with one click. |
| **Dec 7, 2026** | ⚡ **Static data layer** — CDN-first loading with a 3-level fallback chain (CDN → localStorage 24h → live API) plus Service Worker offline caching. Country pages open near-instantly, even offline. |
| **Dec 5, 2026** | 📱 **Mobile lite mode** — phones auto-switch to a lite experience: static background, no blur, instant cards, 30 fps globe. Desktop unchanged. |
| **Dec 3, 2026** | 🛠️ **Performance overhaul** — WebGL leak fix, lazy three.js, compositor-driven animations. Phones stop stuttering. |
| **Nov 24, 2026** | 🌍 **AI briefs for 250/250 countries** — no exclusions — with daily rotation of the oldest entries. |

Full history in the [**CHANGELOG**](CHANGELOG.md).

## Features

- Pick a country by search, or spin the 3D globe
- **Play & explore**: 🎲 *Surprise me* teleports you to a random country, 🏆 *Globe quiz* asks you to find countries on the globe against the clock, ⚔️ *Country duel* compares any two countries head-to-head on population, area, GDP, safety and weather
- Live data for the selection: weather with 7-day forecast (Open-Meteo), ECB exchange rates, US State Department advisory levels, recent earthquakes (USGS), World Bank GDP figures, Wikipedia photos, local clock
- An LLM writes the slow-moving parts — country overview, culture, unwritten rules, safety notes, typical food, places worth visiting, hotel and flight price estimates. Written once, persisted afterwards, so it loads instantly on every later visit
- **Offline-friendly**: Service Worker + static JSON snapshots keep the dashboard usable with no network
- UI in English, Spanish, Italian and French; other locales can be translated on the fly by the same LLM and cached
- Light and dark theme, responsive layout, voice input for the AI chat

## How it works

Three data lanes with very different freshness requirements:

```mermaid
flowchart LR
    subgraph live["Lane 1 — live data (fresh on every request)"]
        B[Browser] --> API["API route<br/>(in-memory TTL cache)"]
        API --> OM["Open-Meteo · Frankfurter/ECB<br/>US State Dept · USGS<br/>World Bank · Wikipedia"]
    end

    subgraph baked["Lane 2 — static snapshots (nightly bake)"]
        GH["GitHub Actions bot<br/>04:30 UTC nightly"] --> EXP["export-static-data.ts --live<br/>merges 3 sources · 250 countries"]
        EXP --> PJ["public/data/*.json<br/>(committed to the repo)"]
        PJ -->|"Vercel CDN + Service Worker"| B
    end

    subgraph briefs["Lane 3 — AI briefs (evergreen, persisted)"]
        DB[(SQLite in repo<br/>250/250 briefs)] --> API
        CRON["Vercel Cron<br/>03:00 UTC daily"] -->|regenerate 2 oldest| TMP["disposable /tmp copy"]
        TMP -->|LLM| TMP2[(updated SQLite)]
        TMP2 -->|commit via GH_TOKEN| REPO["GitHub repo"]
        REPO -->|push triggers| RD["Vercel redeploy"]
    end
```

- **Live data** is fetched per-request with short in-memory caching — nothing to schedule, nothing to go stale.
- **Static snapshots** are pre-baked JSON copies of the country payloads, committed to the repository by the nightly bot and served from the CDN edge. The client reads them first, then falls back:

  ```
  1. CDN static JSON     /data/countries/{CC}.json    → edge-cached, ~instant
  2. localStorage        gtd:country:{CC} (24h TTL)   → survives offline
  3. live API            /api/countries/{CC}          → always correct
  ```

- **AI briefs** are editorial content: generated once, persisted in the committed SQLite database, and rotated daily (the 2 oldest entries get refreshed). The cron commits the updated database straight back to the repository, so every push triggers a redeploy and the site heals itself.

## Data sources

| Category | Source | Updated |
|---|---|---|
| Weather + 7-day forecast | Open-Meteo (fallback wttr.in) | Real-time |
| Exchange rates | open.er-api.com (fallback Frankfurter / ECB) | Daily |
| Travel advisories (levels 1–4) | US State Dept | Daily |
| GDP, GDP per capita | World Bank | Annual |
| Earthquakes | USGS | Real-time |
| Photos | Wikipedia | Stable |
| Local time | IANA tz database | Real-time |
| Countries, translations, coordinates, timezones, currencies | [mledoze/countries](https://github.com/mledoze/countries) | Per release |
| Capitals, population, area | wealthly countries dataset | Per release |
| Briefs, food, places, prices | LLM, generated once and persisted | First visit |
| Static JSON snapshots | Nightly bot, baked from all of the above | Nightly |

Each data source remains subject to its own terms of use.

## Screenshots

| | |
|---|---|
| ![Country view — Japan](docs/screenshots/03-country.png) ![Live data cards](docs/screenshots/04-live-data.png) | ![Play & explore — surprise me, globe quiz, country duel](docs/screenshots/06-play.png) ![Dark mode](docs/screenshots/05-dark.png) |

<p align="center">
  <img src="docs/screenshots/02-globe.png" alt="Intro with the animated 3D globe" width="700" />
</p>

## Running locally

```bash
git clone https://github.com/pirrox809-del/global-travel-dashboard.git
cd global-travel-dashboard
bun install            # or npm install
cp .env.example .env
bun run db:generate    # the SQLite DB is pre-populated, no seed needed
bun run dev            # http://localhost:3000
```

Next.js 16 (App Router), TypeScript 5, Tailwind CSS 4, shadcn/ui, Prisma + SQLite, Framer Motion, react-globe.gl/cobe. `tests/` contains bash smoke checks for the database/runtime build paths.

> To pre-bake the static JSON locally once: `bun run scripts/export-static-data.ts` (add `--live` to also bake weather/FX/advisories — it queries the real APIs, so it takes a few minutes).

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | ✅ | SQLite location (`file:./db/custom.db` in dev) |
| `ZAI_BASE_URL` | for AI chat | Any OpenAI-compatible base URL (…/v1) |
| `ZAI_API_KEY` | for AI chat | Bearer key for the provider |
| `ZAI_MODEL` | optional | Model name — auto-discovered from the provider when unset |
| `ZAI_CHAT_MODEL` | optional | Separate model lane for the chatbot (default `llama-3.1-8b-instant`) |
| `CRON_SECRET` | optional | Secures `/api/cron/refresh` for Vercel Cron |
| `REFRESH_KEY` | optional | Manual trigger: `/api/cron/refresh?key=…&batch=3` |
| `GH_TOKEN` | for commit-back | Fine-grained PAT with *Contents: read/write* |
| `GH_REPO` | for commit-back | `owner/repo` |
| `GH_BRANCH` | optional | Branch for the cron commit-back (default `main`) |

Without the AI variables nothing breaks: live data and all 250 pre-generated briefs keep working — the chatbot just politely says it is not enabled.

## Deploying

Vercel works without configuration: import the repository and deploy. The pre-populated SQLite database ships inside the serverless function and is copied to a writable path at runtime, so the API answers from the first request.

Two things worth knowing:

- Travel AI needs LLM credentials: either a `.z-ai-config` file or `ZAI_BASE_URL` + `ZAI_API_KEY` environment variables. Any OpenAI-compatible endpoint works.
- On serverless, writes are per-instance and ephemeral. If you want *newly generated* briefs to survive restarts, host on Railway or Render with a persistent disk and set `DATABASE_URL=file:/data/custom.db` — or let the cron commit-back handle it on Vercel, which is how this deployment runs.

## Automation: two built-in bots

The repository maintains itself. Two scheduled jobs keep the content fresh, and neither ever touches source code — only data files.

### 🤖 Bot 1 — Brief rotation (Vercel Cron, 03:00 UTC daily)

Calls `/api/cron/refresh` (see `vercel.json`), which regenerates the **2 oldest AI briefs** into a disposable DB copy. With `GH_TOKEN` + `GH_REPO` set, the refreshed database is committed back to the repository, which triggers a redeploy. With ~2 countries refreshed per day, the whole 250-country dataset rotates every ~4 months — appropriate for evergreen editorial content.

You'll see these commits appear on their own: `chore(data): daily auto-refresh of country briefs [cron]`.

### 🌙 Bot 2 — Nightly static-data sync (GitHub Actions, 04:30 UTC)

The [`sync-country-data`](.github/workflows/sync-country-data.yml) workflow keeps the static JSON snapshots fresh:

1. checks out the repo, sets up Bun, installs dependencies, generates the Prisma client;
2. runs `scripts/export-static-data.ts --live` — merges the countries datasets and the local database, then queries the **real APIs** (weather, FX rates, advisories, economy, earthquakes, photos) for all 250 countries with 16 concurrent workers;
3. writes `public/data/countries-lite.json`, `public/data/countries/{CC}.json` and `meta.json`;
4. if anything changed, commits as `github-actions[bot]` and pushes — Vercel redeploys automatically. If nothing changed, it commits nothing.

[![Sync country data](https://img.shields.io/github/actions/workflow/status/pirrox809-del/global-travel-dashboard/sync-country-data.yml?label=Sync%20country%20data&logo=githubactions&logoColor=2088FF)](https://github.com/pirrox809-del/global-travel-dashboard/actions/workflows/sync-country-data.yml)

**Run it manually at any time** (e.g. right after a deploy, or to refresh data on demand):

1. Open the [**Actions tab**](https://github.com/pirrox809-del/global-travel-dashboard/actions/workflows/sync-country-data.yml);
2. select **Sync country data** in the left sidebar;
3. click **Run workflow** → **Run workflow** (green button);
4. after ~3–5 minutes you'll see the commit `chore(data): refresh pre-baked country JSON (nightly sync)` and Vercel will publish the fresh data on its own.

You'll also see these commits appear nightly on their own — that's the bot doing its job. Both bots are documented for contributors in [CONTRIBUTING.md](CONTRIBUTING.md).

## Roadmap

- [x] AI briefs for **all 250 countries** — none excluded
- [x] Play & explore: surprise me, globe quiz, country duel
- [x] Static data layer: CDN JSON + Service Worker + offline fallback
- [x] Nightly data sync bot on GitHub Actions
- [ ] Spoken answers in the AI chat (text-to-speech)
- [ ] Shareable duel links (`?duel=IT-JP`)
- [ ] Community translations beyond the 4 built-in locales

## Project structure

```
src/
├── app/                    # App Router: page, layout, API routes
│   └── api/cron/refresh/   # Daily brief rotation + GitHub commit-back
├── components/
│   ├── ui/                 # shadcn/ui + custom (globe, cursor, animations)
│   ├── dashboard/          # Dashboard sections (weather, economy, culture…)
│   ├── playground/         # Globe quiz + country duel
│   └── sw-register.tsx     # Service Worker registration
├── hooks/
│   └── use-country.ts      # Country data hook (static-first with fallbacks)
├── lib/
│   ├── external/           # External API clients (World Bank, USGS, Open-Meteo…)
│   ├── country-data.ts     # CDN → localStorage → API fallback chain
│   ├── cache.ts            # In-memory cache with TTL
│   ├── db.ts               # Prisma client + serverless-aware DB resolution
│   └── i18n.ts             # UI translations (EN/ES/IT/FR)
└── prisma/schema.prisma    # Data model
public/
├── sw.js                   # Service Worker (SWR for /data/**, offline fallback)
└── data/                   # Pre-baked static JSON — refreshed by the nightly bot
    ├── countries-lite.json #   lightweight list (~250 countries, 4 languages)
    ├── countries/{CC}.json #   full per-country payload
    └── meta.json           #   build metadata
db/custom.db                # Pre-populated SQLite database (250/250 briefs)
scripts/export-static-data.ts  # Static JSON baker (used by the nightly bot)
scripts/                    # Other maintenance: brief pre-generation, backfills
.github/workflows/sync-country-data.yml  # Nightly sync bot
tests/                      # Bash smoke checks for build/runtime paths
```

## Show your support

If this project taught you something, inspired your own build, or you just like spinning the globe — consider giving it a ⭐. It genuinely helps other people find it.

[![Star this repo](https://img.shields.io/badge/⭐-Star_this_repo-38B27D?style=for-the-badge)](https://github.com/pirrox809-del/global-travel-dashboard/stargazers)

[![Star History Chart](https://api.star-history.com/svg?repos=pirrox809-del/global-travel-dashboard&type=Date)](https://star-history.com/#pirrox809-del/global-travel-dashboard&Date)

## Credits

[mledoze/countries](https://github.com/mledoze/countries) · [Open-Meteo](https://open-meteo.com) · [Frankfurter](https://frankfurter.dev) · [US State Dept](https://travel.state.gov) · [World Bank](https://data.worldbank.org) · [USGS](https://earthquake.usgs.gov) · [Wikipedia](https://wikipedia.org) · [shadcn/ui](https://ui.shadcn.com)

## License

[MIT](LICENSE)

---

<details>
<summary><b>🇮🇹 Documentazione in italiano</b></summary>

### Global Travel Dashboard

> Dashboard di viaggio per **250 paesi — nessuno escluso**. Se il progetto ti è piaciuto, lascia una ⭐ sulla repo!

Meteo live, tassi di cambio, avvisi di viaggio, terremoti e dati economici in una sola pagina, insieme a una guida scritta dall'AI — panoramica, cultura, cibo, luoghi, prezzi — generata al primo accesso e salvata nel database. Con in più: 🎲 *Paese sorpresa*, 🏆 *Quiz globo* e ⚔️ *Duello paesi*.

**[Demo live](https://global-travel-dashboard.vercel.app)** — senza registrazione né configurazione.

### Cosa c'è di nuovo

- **8 dic 2026** — 🤖 **Bot notturno su GitHub Actions**: ogni notte alle 04:30 (UTC) il workflow "Sync country data" aggiorna i dati di tutti i 250 paesi e li salva nella repo. Puoi anche lanciarlo a mano quando vuoi.
- **7 dic 2026** — ⚡ **Dati statici su CDN**: le pagine dei paesi si aprono quasi all'istante, e funzionano anche offline (Service Worker + copia locale di 24 ore).
- **5 dic 2026** — 📱 **Modalità lite su mobile**: i telefoni passano da soli a una versione leggera — sfondo statico, nessun blur, card istantanee.
- **3 dic 2026** — 🛠️ **Ripasso di prestazioni**: niente più scatti e lag sui telefoni.

Tutto lo storico nel [**CHANGELOG**](CHANGELOG.md).

### Fonti dei dati

| Categoria | Fonte | Aggiornamento |
|---|---|---|
| Meteo + previsioni 7 giorni | Open-Meteo (fallback wttr.in) | Tempo reale |
| Tassi di cambio | open.er-api.com (fallback Frankfurter / BCE) | Quotidiano |
| Avvisi di viaggio (livelli 1–4) | US State Dept | Quotidiano |
| PIL, PIL pro capite | World Bank | Annuale |
| Terremoti | USGS | Tempo reale |
| Foto | Wikipedia | Stabile |
| Ora locale | IANA tz database | Tempo reale |
| Brief, cibo, luoghi, prezzi | LLM, generato una volta e persistito | Primo accesso |
| Snapshot JSON statici | Bot notturno, generati da tutto il sopra | Ogni notte |

### Avvio locale

```bash
git clone https://github.com/pirrox809-del/global-travel-dashboard.git
cd global-travel-dashboard
bun install            # oppure npm install
cp .env.example .env
bun run db:generate    # il DB SQLite è già pre-popolato
bun run dev            # http://localhost:3000
```

### Pubblicazione

Su Vercel funziona senza alcuna configurazione: importa la repository e fai deploy. Il database SQLite pre-popolato viene incluso nella funzione serverless e copiato in un percorso scrivibile all'avvio, quindi l'API risponde già alla prima richiesta.

Due cose da sapere:

- Travel AI ha bisogno di credenziali LLM: un file `.z-ai-config` oppure le variabili d'ambiente `ZAI_BASE_URL` + `ZAI_API_KEY`. Va bene qualsiasi endpoint OpenAI-compatibile. Senza credenziali nulla si rompe: i dati live e i brief pre-generati continuano a funzionare, solo la chat resta disattivata.
- Su serverless le scritture sono per-istanza ed effimere. Per conservare i brief generati, usa Railway o Render con disco persistente e `DATABASE_URL=file:/data/custom.db` — oppure lascia fare ai due bot, che è come gira questa istanza.

### 🤖 I due bot che lavorano da soli

La repo si mantiene da sola grazie a due "robot" programmati; entrambi toccano solo i file di dati, mai il codice.

**Bot 1 — Rotazione dei brief (Vercel Cron, ogni giorno alle 03:00 UTC).** Rigenera i 2 brief AI più vecchi e salva il database aggiornato nella repo con un commit automatico (`chore(data): daily auto-refresh of country briefs [cron]`). Con circa 2 paesi al giorno, tutto il giro dei 250 paesi si completa ogni ~4 mesi — perfetto per contenuti enciclopedici.

**Bot 2 — Sincronizzazione notturna (GitHub Actions, ogni notte alle 04:30 UTC).** Il workflow **"Sync country data"** fa tutto da solo:

1. installa le dipendenze e prepara il client Prisma;
2. lancia lo script `export-static-data.ts --live`, che chiede alle API reali (meteo, tassi di cambio, avvisi, terremoti, foto) i dati freschi di tutti i 250 paesi;
3. scrive i file JSON statici in `public/data/`;
4. se qualcosa è cambiato, fa un commit con l'account `github-actions[bot]` — e Vercel pubblica automaticamente i dati nuovi. Se non è cambiato nulla, non crea nessun commit.

**Come lanciarlo subito, a mano (2 minuti):**

1. Apri la pagina [**Actions**](https://github.com/pirrox809-del/global-travel-dashboard/actions/workflows/sync-country-data.yml) della repo (link diretto al workflow);
2. nella colonna di sinistra clicca **Sync country data**;
3. a destra clicca **Run workflow** → conferma con il pulsante verde **Run workflow**;
4. dopo ~3–5 minuti vedrai il commit `chore(data): refresh pre-baked country JSON (nightly sync)` e i dati aggiornati andranno online da soli, senza toccare nulla.

**E se il bot non gira? Il sito funziona lo stesso.** Il browser prima cerca il JSON statico su CDN; se non c'è, usa la copia salvata in `localStorage` (valida 24 ore); se manca anche quella, chiama l'API live come sempre. È una catena di sicurezza a 3 livelli: il dato sbagliato non arriva mai a schermo.

</details>
