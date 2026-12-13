<div align="center">

# Global Travel Dashboard

**250 countries. One page. Zero cold starts.**

Live weather, exchange rates, travel advisories, earthquakes and World Bank economics — next to an AI-written guide for every country on Earth.

[Live demo](https://global-travel-dashboard.vercel.app) · [What's new](#whats-new) · [How it works](#how-it-works) · [Automation](#automation-two-bots-keep-it-fresh) · [Quick start](#running-locally)

[![Live demo](https://img.shields.io/badge/Live_demo-global--travel--dashboard.vercel.app-38B27D?style=for-the-badge)](https://global-travel-dashboard.vercel.app)

[![Next.js 16](https://img.shields.io/badge/Next.js_16-000000?style=flat&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![TypeScript 5](https://img.shields.io/badge/TypeScript_5-3178C6?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS_4-38BDF8?style=flat&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat&logo=prisma&logoColor=white)](https://www.prisma.io)
[![Nightly sync](https://img.shields.io/github/actions/workflow/status/pirrox809-del/global-travel-dashboard/sync-country-data.yml?label=nightly%20sync&logo=githubactions&logoColor=2088FF)](https://github.com/pirrox809-del/global-travel-dashboard/actions/workflows/sync-country-data.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-38B27D?style=flat)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/pirrox809-del/global-travel-dashboard?style=flat&logo=github)](https://github.com/pirrox809-del/global-travel-dashboard/stargazers)

</div>

<p align="center">
  <img src="docs/screenshots/02-globe.png" alt="Global Travel Dashboard — animated 3D globe with country search" width="880" />
</p>

## What's new

| Date | Change |
| --- | --- |
| 2026-12-13 | **Travel Guardian** — a discreet shield button in the header. Only after you explicitly consent to GPS + notifications (explained in a transparent opt-in modal first), the app detects when you cross into a new country and sends a localized welcome notification with storms/rain alerts, temperature, safety level and the exchange rate. Coordinates → country is resolved **100% locally** (IANA timezone + bundled country data) and never leaves your device; the weather/safety/FX figures reuse the existing live APIs. No new keys, no account, off with one tap. |
| 2026-12-13 | **OpenRouter migration + full language switching** — the LLM backend moved from the ZAI SDK to [OpenRouter](https://openrouter.ai) (`src/lib/zai.ts`, plain fetch, no SDK): free models (`:free`) power the Travel AI chat, AI briefs and on-the-fly country-content translations. Switching language now translates the whole page — UI *and* generated country content (overview, culture, food, places…) — and caches it per language. Also fixed: tilted/swinging country photos (Polaroid carousel physics) and a dark/light theme-switch stutter (View Transitions crossfade). |
| 2026-12-08 | **Nightly sync bot on GitHub Actions** — every night at 04:30 UTC the "Sync country data" workflow re-exports all 250 country payloads from the live APIs and commits them to the repository. Runs unattended, and can also be triggered manually from the Actions tab. |
| 2026-12-07 | **Static data layer** — country payloads pre-baked as CDN static JSON with a three-level fallback chain (CDN → localStorage → live API) and Service Worker offline caching. Country pages open near-instantly, even offline. |
| 2026-12-05 | **Mobile lite mode** — phones auto-switch to a lighter experience: static background, no blur, instant cards, 30 fps globe. Desktop unchanged. |
| 2026-12-03 | **Performance overhaul** — WebGL leak fixed, three.js lazy-loaded, compositor-driven animations. No more stuttering on phones. |
| 2026-11-24 | **AI briefs for all 250 countries** — none excluded — with daily rotation of the oldest entries. |

Full history in the [CHANGELOG](CHANGELOG.md).

## Features

- **Every country on Earth** — 250 destinations, none excluded. Pick one by search, or spin the 3D globe.
- **Live data per country** — weather with a 7-day forecast, ECB exchange rates, US State Department advisory levels, recent earthquakes, World Bank GDP figures, Wikipedia photos, and the local clock.
- **AI-written guides** — overview, culture, unwritten rules, safety notes, typical food, places worth visiting, hotel and flight price estimates. Generated once, persisted in the database, instant on every later visit.
- **Play and explore** — *Surprise me* drops you in a random country; *Globe quiz* times you finding countries on the globe; *Country duel* compares any two countries head-to-head on population, area, GDP, safety and weather.
- **Travel Guardian (optional)** — one tap on the shield in the header, a full explanation, and only then permission requests. While the site is open it watches your GPS; when you enter a new country it pops a notification with the weather alerts, safety level and exchange rate for where you just landed. Position never leaves the device, and it turns off with a single tap. As a web app it checks while the site is open — not in the background with the phone locked (iPhone needs the PWA installed to Home Screen for notifications).
- **Fast by default** — static snapshots served from the CDN edge, a Service Worker for offline use, and an automatic lite mode on phones.
- **Four languages, fully translated** — English, Spanish, Italian and French. The UI strings are built in; the AI-generated country content (overview, culture, food, places, tips…) is translated on the fly via OpenRouter when you switch language and then cached per language. Other locales can use the same on-the-fly translation path.
- Light and dark theme, responsive layout, voice input for the AI chat.

## How it works

Three data lanes, each with its own freshness requirements:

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
        DB[("SQLite in repo<br/>250/250 briefs")] --> API
        CRON["Vercel Cron<br/>03:00 UTC daily"] -->|regenerate 2 oldest| TMP["disposable /tmp copy"]
        TMP -->|LLM| TMP2[(updated SQLite)]
        TMP2 -->|commit via GH_TOKEN| REPO[GitHub repo]
        REPO -->|push triggers| RD[Vercel redeploy]
    end
```

- **Live data** is fetched per-request with short in-memory caching — nothing to schedule, nothing to go stale.
- **Static snapshots** are pre-baked JSON copies of the country payloads, committed to the repository nightly by the sync bot and served from the CDN edge. The client always takes the fastest path that works:

  | Priority | Source | Guarantee |
  | --- | --- | --- |
  | 1 | CDN static JSON — `/data/countries/{CC}.json` | Edge-cached, near-instant |
  | 2 | localStorage copy — 24 h TTL | Works offline, survives CDN hiccups |
  | 3 | Live API — `/api/countries/{CC}` | Always correct, LLM generation included |

- **AI briefs** are editorial content: generated once, persisted in the committed SQLite database, and rotated daily (the 2 oldest entries get refreshed). The cron commits the updated database straight back to the repository, so every push triggers a redeploy and the site heals itself.

## Data sources

| Category | Source | Updated |
| --- | --- | --- |
| Weather + 7-day forecast | Open-Meteo (fallback wttr.in) | Real-time |
| Exchange rates | open.er-api.com (fallback Frankfurter / ECB) | Daily |
| Travel advisories (levels 1–4) | US State Dept | Daily |
| GDP, GDP per capita | World Bank | Annual |
| Earthquakes | USGS | Real-time |
| Photos | Wikipedia | Stable |
| Local time | IANA tz database | Real-time |
| Country from GPS coordinates (Travel Guardian) | `tz-lookup` + `countries-and-timezones`, bundled and resolved **locally on-device** | Instant, offline |
| Country names, translations, coordinates, timezones, currencies | [mledoze/countries](https://github.com/mledoze/countries) | Per release |
| Capitals, population, area | wealthly countries dataset | Per release |
| Briefs, food, places, prices | LLM via OpenRouter, generated once and persisted | First visit |
| Country-content translations | LLM via OpenRouter, cached per language | Language switch |
| Static JSON snapshots | Nightly bot, baked from all of the above | Nightly |

Each data source remains subject to its own terms of use.

## Screenshots

<p>
  <img src="docs/screenshots/03-country.png" alt="Country dashboard — Japan" width="49.5%" />
  <img src="docs/screenshots/04-live-data.png" alt="Live data — weather, exchange rates, advisory" width="49.5%" />
</p>
<p>
  <img src="docs/screenshots/06-play.png" alt="Play and explore — surprise me, globe quiz, country duel" width="49.5%" />
  <img src="docs/screenshots/05-dark.png" alt="Dark mode" width="49.5%" />
</p>

## Running locally

> [!TIP]
> Everything works with no API keys at all — the database ships pre-populated with all 250 briefs. Adding a free [OpenRouter](https://openrouter.ai/keys) key as `ZAI_API_KEY` enables the AI chat, new brief generation and full country-content translation when switching language.

```bash
git clone https://github.com/pirrox809-del/global-travel-dashboard.git
cd global-travel-dashboard
bun install            # or npm install
cp .env.example .env
bun run db:generate    # the SQLite DB is pre-populated, no seed needed
bun run dev            # http://localhost:3000
```

Next.js 16 (App Router), TypeScript 5, Tailwind CSS 4, shadcn/ui, Prisma + SQLite, Framer Motion, react-globe.gl/cobe. `tests/` contains bash smoke checks for the database and runtime build paths.

To pre-bake the static JSON locally: `bun run scripts/export-static-data.ts`. Add `--live` to also bake weather, FX rates, advisories, economy, earthquakes and photos — it queries the real APIs, so it takes a few minutes.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | SQLite location (`file:../db/custom.db` in dev) |
| `ZAI_BASE_URL` | For AI features | OpenRouter base URL (default `https://openrouter.ai/api/v1`) — any OpenAI-compatible endpoint works |
| `ZAI_API_KEY` | For AI features | OpenRouter API key (free at [openrouter.ai/keys](https://openrouter.ai/keys), no credit card needed) |
| `ZAI_MODEL` | Optional | Model for briefs/translations (default `openrouter/free` — auto-routed to a free model) |
| `ZAI_CHAT_MODEL` | Optional | Separate model lane for the chatbot (default `openai/gpt-oss-120b:free`) |
| `CRON_SECRET` | Optional | Secures `/api/cron/refresh` for Vercel Cron |
| `REFRESH_KEY` | Optional | Manual trigger: `/api/cron/refresh?key=…&batch=3` |
| `GH_TOKEN` | For commit-back | Fine-grained PAT with *Contents: read/write* |
| `GH_REPO` | For commit-back | `owner/repo` |
| `GH_BRANCH` | Optional | Branch for the cron commit-back (default `main`) |

Without the AI variables nothing breaks: live data and all 250 pre-generated briefs keep working — the chatbot politely says it is not enabled, and country content stays in English when switching language. The variable names keep the historical `ZAI_` prefix; the provider behind them is OpenRouter.

## Deploying

Vercel works without configuration: import the repository and deploy. The pre-populated SQLite database ships inside the serverless function and is copied to a writable path at runtime, so the API answers from the first request.

Two things worth knowing:

- Travel AI needs LLM credentials: set `ZAI_BASE_URL` + `ZAI_API_KEY` to your [OpenRouter](https://openrouter.ai/keys) key. Any OpenAI-compatible endpoint works too — the client is a plain fetch implementation with automatic free-model fallback discovery.
- On serverless, writes are per-instance and ephemeral. If you want *newly generated* briefs to survive restarts, host on Railway or Render with a persistent disk and set `DATABASE_URL=file:/data/custom.db` — or let the cron commit-back handle it on Vercel, which is how this deployment runs.

## Automation: two bots keep it fresh

The repository maintains itself. Two scheduled jobs keep the content current, and neither ever touches source code — only data files.

### Brief rotation — Vercel Cron, 03:00 UTC daily

Calls `/api/cron/refresh` (see `vercel.json`), which regenerates the 2 oldest AI briefs into a disposable DB copy. With `GH_TOKEN` + `GH_REPO` set, the refreshed database is committed back to the repository, which triggers a redeploy. With ~2 countries refreshed per day, the whole 250-country dataset rotates every ~4 months — appropriate for evergreen editorial content.

These commits appear on their own: `chore(data): daily auto-refresh of country briefs [cron]`.

### Nightly data sync — GitHub Actions, 04:30 UTC

The [`sync-country-data`](.github/workflows/sync-country-data.yml) workflow keeps the static JSON snapshots fresh:

1. Checks out the repository, sets up Bun, installs dependencies, generates the Prisma client.
2. Runs `scripts/export-static-data.ts --live`, which queries the real APIs (weather, FX rates, advisories, economy, earthquakes, photos) for all 250 countries with 16 concurrent workers.
3. Writes `public/data/countries-lite.json`, `public/data/countries/{CC}.json` and `meta.json`.
4. If anything changed, commits as `github-actions[bot]` and pushes — Vercel redeploys automatically. If nothing changed, it commits nothing.

[![Sync country data](https://img.shields.io/github/actions/workflow/status/pirrox809-del/global-travel-dashboard/sync-country-data.yml?label=Sync%20country%20data&logo=githubactions&logoColor=2088FF)](https://github.com/pirrox809-del/global-travel-dashboard/actions/workflows/sync-country-data.yml)

**Run it manually at any time** — to refresh the data on demand, or right after a deploy:

1. Open the [**Actions tab**](https://github.com/pirrox809-del/global-travel-dashboard/actions/workflows/sync-country-data.yml) of the repository (direct link to the workflow).
2. Select **Sync country data** in the left sidebar.
3. Click **Run workflow**, then confirm with the green **Run workflow** button.
4. After ~3–5 minutes the commit `chore(data): refresh pre-baked country JSON (nightly sync)` appears, and Vercel publishes the fresh data on its own.

If the nightly sync hasn't run yet, the site still works: the client falls back to localStorage, then to the live API — the data on screen is never wrong, just fetched the slower way.

Both bots are documented for contributors in [CONTRIBUTING.md](CONTRIBUTING.md).

## Roadmap

- [x] AI briefs for all 250 countries — none excluded
- [x] Play and explore: surprise me, globe quiz, country duel
- [x] Static data layer: CDN JSON, Service Worker, offline fallback
- [x] Nightly data sync bot on GitHub Actions
- [x] OpenRouter backend: free-model chat, briefs and full page translation (EN/ES/IT/FR)
- [x] Travel Guardian: optional GPS country-change alerts with weather, safety and FX (consent-first, 100% local geocoding)
- [ ] Spoken answers in the AI chat (text-to-speech)
- [ ] Shareable duel links (`?duel=IT-JP`)
- [ ] Community translations beyond the four built-in locales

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
│   │   └── travel-guardian.tsx # Travel Guardian header button + consent modal
├── hooks/
│   ├── use-country.ts      # Country data hook (static-first with fallbacks)
│   │   └── use-travel-guardian.ts # Travel Guardian state machine (watch + country-change detection)
├── lib/
│   ├── external/           # External API clients (World Bank, USGS, Open-Meteo…)
│   ├── country-data.ts     # CDN → localStorage → API fallback chain
│   ├── cache.ts            # In-memory cache with TTL
│   ├── db.ts               # Prisma client + serverless-aware DB resolution
│   ├── travel-guardian.ts  # Local GPS→country lookup, briefs and notifications
│   ├── zai.ts              # LLM client (OpenRouter, historical ZAI_* names)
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

## Contributing

Pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for the ground rules and a map of the codebase.

If this project taught you something, inspired your own build, or you just like spinning the globe, consider leaving a star on the repository — it genuinely helps other people find it.

[![Star History Chart](https://api.star-history.com/svg?repos=pirrox809-del/global-travel-dashboard&type=Date)](https://star-history.com/#pirrox809-del/global-travel-dashboard&Date)

## Credits

[mledoze/countries](https://github.com/mledoze/countries) · [Open-Meteo](https://open-meteo.com) · [Frankfurter](https://frankfurter.dev) · [US State Dept](https://travel.state.gov) · [World Bank](https://data.worldbank.org) · [USGS](https://earthquake.usgs.gov) · [Wikipedia](https://wikipedia.org) · [shadcn/ui](https://ui.shadcn.com)

## License

[MIT](LICENSE)

---

<details>
<summary>Documentazione in italiano</summary>

### Global Travel Dashboard

Dashboard di viaggio per **250 paesi — nessuno escluso**. Meteo live, tassi di cambio, avvisi di viaggio, terremoti e dati economici in una sola pagina, insieme a una guida scritta dall'AI — panoramica, cultura, cibo, luoghi, prezzi — generata al primo accesso e salvata nel database. Con in più: *Paese sorpresa*, *Quiz globo* e *Duello paesi*.

**[Demo live](https://global-travel-dashboard.vercel.app)** — senza registrazione né configurazione.

#### Novità

| Data | Novità |
| --- | --- |
| 13/12/2026 | **Travel Guardian**: pulsante scudo discreto nella barra superiore. Solo dopo il tuo consenso esplicito a GPS + notifiche (prima spiegato in una modale trasparente), l'app rileva l'ingresso in un nuovo paese e invia una notifica localizzata di benvenuto con allerte meteo (temporali, pioggia), temperatura, livello di sicurezza e tasso di cambio. La conversione coordinate → paese avviene **100% in locale** sul dispositivo (fuso IANA + dati paesi inclusi nel pacchetto) e le coordinate non lasciano mai il dispositivo; meteo/sicurezza/FX riusano le API live esistenti. Nessuna nuova chiave, nessun account, si spegne con un tap. |
| 13/12/2026 | Passaggio a OpenRouter + traduzione completa della pagina: il backend LLM usa ora OpenRouter (modelli gratuiti `:free`) per chat, brief e traduzioni; cambiando lingua si traduce tutta la pagina — interfaccia e contenuti dei paesi — con cache per lingua. Corretti anche: foto dei paesi storte/oscillanti e scatto nel cambio tema chiaro/scuro. |
| 08/12/2026 | Bot notturno su GitHub Actions: ogni notte alle 04:30 UTC il workflow "Sync country data" aggiorna i dati di tutti i 250 paesi e li salva nella repo. Può essere lanciato anche a mano, dalla scheda Actions. |
| 07/12/2026 | Dati statici su CDN: le pagine dei paesi si aprono quasi all'istante e funzionano anche offline (Service Worker + copia locale di 24 ore). |
| 05/12/2026 | Modalità lite su mobile: i telefoni passano da soli a una versione leggera — sfondo statico, nessun blur, card istantanee. |
| 03/12/2026 | Ripasso di prestazioni: niente più scatti e lag sui telefoni. |
| 24/11/2026 | Guide AI per tutti i 250 paesi, con rotazione quotidiana dei più vecchi. |

Storico completo nel [CHANGELOG](CHANGELOG.md).

#### Fonti dei dati

| Categoria | Fonte | Aggiornamento |
| --- | --- | --- |
| Meteo + previsioni 7 giorni | Open-Meteo (fallback wttr.in) | Tempo reale |
| Tassi di cambio | open.er-api.com (fallback Frankfurter / BCE) | Quotidiano |
| Avvisi di viaggio (livelli 1–4) | US State Dept | Quotidiano |
| PIL, PIL pro capite | World Bank | Annuale |
| Terremoti | USGS | Tempo reale |
| Foto | Wikipedia | Stabile |
| Ora locale | IANA tz database | Tempo reale |
| Brief, cibo, luoghi, prezzi | LLM, generato una volta e persistito | Primo accesso |
| Snapshot JSON statici | Bot notturno, generati da tutto il sopra | Ogni notte |

#### Avvio locale

```bash
git clone https://github.com/pirrox809-del/global-travel-dashboard.git
cd global-travel-dashboard
bun install            # oppure npm install
cp .env.example .env
bun run db:generate    # il DB SQLite è già pre-popolato
bun run dev            # http://localhost:3000
```

#### Pubblicazione

Su Vercel funziona senza alcuna configurazione: importa la repository e fai deploy. Il database SQLite pre-popolato viene incluso nella funzione serverless e copiato in un percorso scrivibile all'avvio, quindi l'API risponde già alla prima richiesta.

Due cose da sapere:

- Travel AI ha bisogno di credenziali LLM: imposta `ZAI_BASE_URL` + `ZAI_API_KEY` con una chiave gratuita di [OpenRouter](https://openrouter.ai/keys) (i nomi `ZAI_*` sono storici; il provider è OpenRouter). Va bene qualsiasi endpoint OpenAI-compatibile. Senza credenziali nulla si rompe: i dati live e i brief pre-generati continuano a funzionare, solo la chat resta disattivata e i contenuti dei paesi restano in inglese.
- Su serverless le scritture sono per-istanza ed effimere. Per conservare i brief generati, usa Railway o Render con disco persistente e `DATABASE_URL=file:/data/custom.db` — oppure lascia fare ai due bot, che è come gira questa istanza.

#### I due bot che lavorano da soli

La repo si mantiene da sola grazie a due processi programmati; entrambi toccano solo i file di dati, mai il codice.

**Rotazione dei brief — Vercel Cron, ogni giorno alle 03:00 UTC.** Rigenera i 2 brief AI più vecchi e salva il database aggiornato nella repo con un commit automatico (`chore(data): daily auto-refresh of country briefs [cron]`). Con circa 2 paesi al giorno, l'intero giro dei 250 paesi si completa ogni ~4 mesi — perfetto per contenuti enciclopedici.

**Sincronizzazione notturna — GitHub Actions, ogni notte alle 04:30 UTC.** Il workflow "Sync country data" fa tutto da solo:

1. installa le dipendenze e prepara il client Prisma;
2. lancia lo script `export-static-data.ts --live`, che chiede alle API reali (meteo, tassi di cambio, avvisi, terremoti, foto) i dati freschi di tutti i 250 paesi;
3. scrive i file JSON statici in `public/data/`;
4. se qualcosa è cambiato, fa un commit con l'account `github-actions[bot]` — e Vercel pubblica automaticamente i dati nuovi. Se non è cambiato nulla, non crea nessun commit.

**Per lanciarlo subito, a mano (due minuti):**

1. Apri la pagina [**Actions**](https://github.com/pirrox809-del/global-travel-dashboard/actions/workflows/sync-country-data.yml) della repo (link diretto al workflow);
2. nella colonna a sinistra seleziona **Sync country data**;
3. premi **Run workflow**, poi conferma con il pulsante verde **Run workflow**;
4. dopo ~3–5 minuti compare il commit `chore(data): refresh pre-baked country JSON (nightly sync)` e i dati aggiornati vanno online da soli, senza toccare nulla.

**E se il bot non gira? Il sito funziona lo stesso.** Il browser cerca prima il JSON statico su CDN; se non c'è, usa la copia salvata in `localStorage` (valida 24 ore); se manca anche quella, chiama l'API live come sempre. Una catena di sicurezza a tre livelli: il dato che vedi a schermo è sempre valido.

</details>
