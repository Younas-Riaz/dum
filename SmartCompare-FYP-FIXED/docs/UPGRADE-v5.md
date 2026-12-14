# SmartCompare v5 — delivery notes

This document is the hand-over for the v4 → v5 upgrade. It covers what changed, every
created/modified file, how to migrate an existing database, how to install and test,
the environment variables, Vercel deployment, scraping limitations, and the final test
results. The user-facing quick start stays in [`README.md`](../README.md); the database
diagram and table list are in [`docs/DATABASE.md`](DATABASE.md).

---

## 1. Change summary

### Live search is now real scraping

* New public-page scrapers read **Amazon, eBay, Etsy and Shopify** search/product pages.
  No marketplace API key is required for searching. Optional Amazon Creators / eBay
  Browse / Etsy Open API keys are still used when configured, but unconfigured stores
  fall back to the public scrapers automatically (`lib/providers/index.js`).
* Scraped results are kept separate from the admin catalogue. The catalogue is only
  matched alongside scraped offers, never mixed into them.
* Each listing gives title, image, price, currency, seller, rating, availability, URL
  and specs where the page exposes them (JSON-LD, Open Graph, meta tags and HTML).
* Safety: request timeout, per-host throttle, 3-minute in-memory cache, concurrency cap
  of 2 sources, 8-item cap per source, de-duplication, `robots.txt` check, and
  `source_url` + `fetched_at` stored on every saved offer. Captchas / login walls are
  treated as failures and logged, never bypassed.

### Smart cross-store matching

* `lib/matching.js` fingerprints products from brand, model code, storage/RAM, colour,
  accessory words and text similarity. Equivalent listings are grouped; different
  storage variants, colours and accessories are not merged.
* The live comparison view (`/live/search`, `/live/link`) and the scrape view
  (`/scrape/search`) use the same matching rules, so a product is grouped consistently
  whichever endpoint produced it.

### Albert AI Assistant (formerly SmartBot)

* Rebranded everywhere in the API, UI, settings and plan copy, while all existing NLP
  intent names and behaviour are preserved.
* New RAG layer `lib/albert.js`: answers come from the seeded `albert_knowledge` table
  and live SmartCompare DB data (popular searches, comparisons, latest scraped products)
  before falling back to the glossary/calculators or an optional LLM.
* English + Roman Urdu, conversation memory, product cards and comparison links.
* Albert never invents a price or spec: unknown questions get an honest “I don’t know”
  instead of a fabricated answer.

### Admin analytics

* **Logs** — one unified stream for searches, scraping success/failure, comparisons,
  chatbot, admin actions and errors, with type/status/keyword/date-range filters and
  pagination (plus scoped clearing).
* **Activity History** — timeline of searches, product views, store fetches,
  comparisons, chats, favourites, alerts and admin actions, with date filters and
  click-through links.
* **Trends** — daily + weekly usage, top/trending searches, categories, brands, stores,
  source health and most-compared products, all from real DB rows and labelled as
  *SmartCompare usage trends* (not global market data).
* **Most Searched Comparisons** — popular product combinations, counts, last searched,
  category, top stores and comparisons by category.
* **Categories** — dynamic real counts, trending count, brands and average price from
  scraped products and comparison history, in addition to catalogue counts.

### Database

* Six new tables: `scraped_products`, `scraped_offers`, `scraping_logs`,
  `source_status`, `analytics_events`, `albert_knowledge` (23 tables total).
* `SCHEMA_VERSION` raised from 4 to 5. New indexes and unique constraints; existing
  tables and user data are untouched. PostgreSQL and SQLite compatible.
* Sample SQL regenerated for both engines.

---

## 2. Created / modified files

### Created

| File | Purpose |
|------|---------|
| `lib/scrapers/generic.js` | Shared scraper helpers: headers, timeouts, throttle, robots.txt, cache, HTML/JSON-LD parsing, price parsing. |
| `lib/scrapers/amazon.js` | Amazon public search + product page parser. |
| `lib/scrapers/ebay.js` | eBay public search + product page parser. |
| `lib/scrapers/etsy.js` | Etsy public search + product page parser (JSON-LD first). |
| `lib/scrapers/shopify.js` | Shopify `/search/suggest.json` + `/products/<handle>.js` parser. |
| `lib/scrapers/index.js` | Orchestration: source registry, concurrency pool, caching, persistence, scrape logs, source health. |
| `lib/matching.js` | Cross-store fingerprint, variant/accessory detection, grouping, category inference. |
| `lib/analytics.js` | First-party event writer used by search, product, comparison and chat routes. |
| `lib/albert.js` | Albert RAG layer: knowledge lookup, site facts, grounded answers, honest fallback. |
| `lib/routes/scrape.js` | `/scrape/status`, `/scrape/search`, admin scrape logs and source status. |
| `database/schema.sqlite.sql` | Generated SQLite schema (schema v5, 23 tables). |
| `docs/UPGRADE-v5.md` | This delivery document. |

### Modified

| File | Change |
|------|--------|
| `lib/schema.js` | `SCHEMA_VERSION = 5`; six new tables, indexes, unique rules and `COLLECTIONS` mappings. |
| `lib/seed.js` | `ALBERT_KNOWLEDGE` seed rows (English + Roman Urdu) and idempotent seeding. |
| `lib/providers/index.js` | Fall back to public scrapers when a store API key is missing; shared matching + persistence. |
| `lib/routes/live.js` | Persist scraped results, track `live_search` / `comparison` analytics, use shared matching. |
| `lib/routes/chat.js` | Load Albert knowledge, pass DB/store to the NLP engine, log chat + analytics. |
| `lib/routes/catalog.js` | `/meta` dynamic categories (`scraped_count`, `trending`, brands, average price) and product-view analytics. |
| `lib/routes/admin.js` | Rebuilt `/admin/logs`, `/admin/activity`, `/admin/trends`, `/admin/most-searched`, `/admin/categories`; scrape-log and source-status endpoints. |
| `lib/router.js` | Registered the scrape routes. |
| `lib/nlp.js` | Albert wiring after knowledge lookup, before trained intents; SmartBot strings rebranded. |
| `lib/settings.js`, `lib/knowledge.js`, `lib/plans.js`, `lib/routes/system.js` | SmartBot → Albert copy; settings/health text updated. |
| `public/js/chatbot.js` | Albert widget: welcome text, header, aria labels. |
| `public/js/views/home.js`, `public/js/views/pages.js` | Albert branding in marketing copy. |
| `public/js/views/admin.js` | Logs/activity/trends/most-searched/categories consume the enriched data, date filters and price formatting. |
| `public/css/app.css` | Small responsive styles for the new admin content (badges, filters, tables). |
| `tests/db.mjs` | Table count 17 → 23. |
| `tests/run.mjs` | Scraper parser fixtures, matching, Albert RAG, analytics and enriched admin endpoint checks. |
| `tests/mocks.mjs` | Mocked public HTML pages for Amazon/eBay/Etsy + Shopify, robots.txt; no real network in tests. |
| `database/schema.sql` | Regenerated from `lib/schema.js` (schema v5, 23 tables). |
| `docs/DATABASE.md` | 23 tables, new tables documented, ER diagram and v4→v5 upgrade notes. |
| `README.md` | v5 overview, new features, scraping rules, Albert, admin pages, tests, troubleshooting. |
| `package.json` | Version 5.0.0, updated description (scripts unchanged). |

> No framework migration and no rebuild: the existing SPA, router, auth, plans, catalogue,
> comparison, email and admin structure are kept. No existing user data is dropped.

---

## 3. Database migration (schema 4 → 5)

Nothing has to be run by hand for a normal upgrade:

1. On startup `ensureSchema()` reads `settings.schema_version` and compares it with
   `SCHEMA_VERSION = 5`.
2. If they differ, the new tables are created with `CREATE TABLE IF NOT EXISTS`, the
   new indexes are added and the version row is updated.
3. On PostgreSQL this runs under an advisory lock, so two serverless cold starts cannot
   race. On SQLite the file is opened serially by the local server.
4. The next start runs the idempotent seed loop, which fills `albert_knowledge` only if
   it is empty.

Existing users, products, comparisons, chat history, settings and API keys are not
touched. The six new tables are additive.

**Manual upgrade (optional):** paste `database/schema.sql` (PostgreSQL) or
`database/schema.sqlite.sql` (SQLite) into your SQL editor. Both are idempotent, so they
are safe to run more than once.

**Verify:** open `GET /api/health` and check `schema` is `5` (or higher), or Admin →
**Database** and confirm **23 tables**.

**Rollback:** v4 ignores the new tables; keep a backup from Admin → Database → *Download
backup (JSON)* before deploying if you want a guaranteed restore point.

---

## 4. Local install, run and test

Requirements: **Node.js 22.13 or newer** (built-in SQLite is used for local storage).

```bash
npm install          # only dependency: pg
npm run dev          # http://localhost:3000
```

Local data is stored in `.data/smartcompare.sqlite` and persists between restarts.
Without `DATABASE_URL` on Vercel the app uses in-memory SQLite (demo mode, resets on
cold start). Set `DATABASE_URL` (or `POSTGRES_URL` / `POSTGRES_PRISMA_URL` /
`NEON_DATABASE_URL` / `POSTGRES_URL_NON_POOLING`) for PostgreSQL.

First admin login: `admin@smartcompare.com` / `admin123` — change it immediately. To
create your own admin, set `ADMIN_EMAIL` / `ADMIN_PASSWORD` before the first start.

### Tests

```bash
npm test             # node tests/db.mjs && node tests/run.mjs
```

If PowerShell blocks `npm.ps1` with an execution-policy error, use `npm.cmd test` or run
the two files directly:

```bash
node tests/db.mjs
node tests/run.mjs
```

The scraper tests use local mocked HTML fixtures (`tests/mocks.mjs`). They never hit the
real stores. Production requests never use fixtures.

---

## 5. Environment variables

Only `AUTH_SECRET` is required for a real deployment. Everything else is optional.

| Variable | Required | Purpose |
|----------|----------|---------|
| `AUTH_SECRET` | Yes (production) | Signs login cookies and encrypts saved API keys (AES-256-GCM). Use a long random string, e.g. `openssl rand -hex 32`. Changing it invalidates saved API keys/sessions. |
| `DATABASE_URL` | Recommended | PostgreSQL connection string (Neon / Vercel Postgres / Supabase). Also accepted: `POSTGRES_URL`, `POSTGRES_PRISMA_URL`, `NEON_DATABASE_URL`, `POSTGRES_URL_NON_POOLING`. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Optional | First admin account, used only when the database has no users. |
| `SEED_DEMO` | Optional | `1` also loads the 12 sample catalogue products on first start. |
| `AMAZON_CREATORS_CLIENT_ID`, `AMAZON_CREATORS_CLIENT_SECRET`, `AMAZON_PARTNER_TAG` | Optional | Amazon Creators API. Without them the public Amazon scraper is used. |
| `AMAZON_CREATORS_VERSION`, `AMAZON_MARKETPLACE` | Optional | Amazon region / marketplace (default `3.1`, `www.amazon.com`). |
| `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET`, `EBAY_MARKETPLACE` | Optional | eBay Browse API. Without them the public eBay scraper is used. |
| `ETSY_API_KEY`, `ETSY_SHARED_SECRET` | Optional | Etsy Open API v3. Without them the public Etsy scraper is used. |
| `SHOPIFY_STORES` | Optional | Comma-separated Shopify stores searched by product name (product links work without it). |
| `AI_PROVIDER` | Optional | `auto` (default) or `gemini` / `anthropic` / `groq` / `openrouter` / `openai`. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Optional | Google Gemini (free tier available). One AI provider is enough. |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_CHAT_MODEL`, `ANTHROPIC_VISION_MODEL` | Optional | Claude chat/vision. |
| `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `OPENAI_API_KEY` | Optional | Alternative AI providers / vision. |
| `FX_RATES` | Optional | JSON overrides for approximate currency → PKR rates, e.g. `{"USD":280,"EUR":305}`. |

Keys can also be entered later in **Admin → API keys** (stored encrypted, no redeploy).
Priority: Admin panel → environment variable → `config/api-keys.js`.

Live scraping and Albert’s grounded answers work with **no optional keys at all**.

---

## 6. Vercel deployment

1. Push the repository to GitHub.
2. Vercel → **Add New → Project** → import the repo. **Framework Preset = Other.**
   If the app lives in a sub-folder, set **Settings → Build & Deployment → Root
   Directory** to that folder.
3. Vercel → **Storage → Create → Neon (Postgres)** → *Connect to project* (Production).
   Vercel adds `DATABASE_URL` automatically.
4. **Settings → Environment Variables** → add `AUTH_SECRET` (long random string).
   Optionally add the AI / store keys from section 5.
5. **Deployments → ⋯ → Redeploy** so the new environment variables are picked up.
6. Open `https://your-site.vercel.app/api/health` — expect `"ok":true`,
   `"db":"postgres"` and `"schema":5`. Tables are created on the first request.

Notes:

* No `server.js` / `app.js` / `index.js` in the repo root (the local server is
  `dev-server.js`); otherwise Vercel picks the wrong entry point.
* Without `DATABASE_URL` the deployment runs in demo mode (yellow banner, data resets).
* Scrapers run inside the serverless function, subject to its timeout. A slow or
  blocking store degrades to “no offers” for that source instead of failing the request.
* Function regions: stores may rate-limit data-centre IPs. Choose a nearby region if
  you consistently get empty Amazon/Etsy results.

---

## 7. Scraping behaviour and known limitations

**What is respected**

* Public HTML, JSON-LD, Open Graph and meta tags only — no login, no paywall, no captcha
  solving, no security bypass.
* `robots.txt` is checked before a search page is fetched, using group-aware parsing
  (`User-agent` groups, `Allow` and `Disallow`, wildcard/end anchors; longest match wins).
  Disallowed pages are skipped and the source is marked blocked instead of retried.
* Per-host throttle, request timeout, 3-minute cache, at most 2 sources in parallel and
  8 items per source keep load low.
* Every persisted product/offer stores the store URL and fetch timestamp for provenance.

**Known limitations**

* eBay and Etsy currently disallow automated search-result paths in `robots.txt`, so their
  public search sources report a clear "robots.txt disallows" note and the UI shows a
  deeplink. Configure the optional eBay/Etsy API keys to search those stores directly.
  Amazon search is allowed by its robots.txt; Shopify uses public storefront JSON.
* Amazon occasionally serves a price-less variant of its search page. The scraper makes
  up to two polite, throttled retries before recording an empty result.
* Amazon, eBay and Etsy frequently rate-limit or challenge data-centre IPs. When that
  happens the source returns no offers and the failure is recorded in Admin → Logs and
  the source-status table. This is expected behaviour, not a bug.
* Store HTML changes over time. Parsers prefer stable JSON-LD / Open Graph data, but a
  layout change can still reduce extraction quality until the parser is updated.
* Ratings, sellers and availability exist only when the page exposes them; missing
  fields stay empty rather than being guessed.
* Prices are shown in the store currency with an approximate PKR conversion from static
  rates (`lib/fx.js` / `FX_RATES`). They are indicative, not a checkout quote.
* Shopify name search covers the stores listed in `SHOPIFY_STORES`; product links work
  for any Shopify store.
* Scraping does not guarantee every store or every variant for a query. The comparison
  page shows only what was actually fetched and verified.
* Vercel function time limits and cold starts can make the first search slower. The
  cache helps repeated queries.

---

## 8. Final test results

Run on the delivered tree:

```
node tests/db.mjs    → 25 checks passed (SQLite in-memory, 23 tables, cascades, uniques)
node tests/run.mjs   → 273 passed, 0 failed
                       76 external store calls, all mocked (no real network)
```

`npm test` runs exactly these two files. All edited JavaScript files also pass
`node --check`.

Manual live verification (real network, not part of the test suite):

```
GET /api/scrape/search?q=shoes&platforms=shopify   → 8 real Allbirds offers (HTTP 200)
GET /api/live/search?q=shoes                       → Shopify + Amazon offers, groups formed
GET /api/live/search?q=sony wh-1000xm5             → Amazon offers with price + source URL
GET /api/scrape/search?platforms=ebay,etsy         → clear robots.txt-disallowed notes
Admin UI sweep (overview, trends, most-searched, logs, activity, chatbot alerts,
categories, database) + Albert widget               → 0 console errors
```

Coverage highlights:

* Database: schema/tables, seed, CRUD, cascades, unique rules, settings encryption/export.
* Auth/plans/catalogue/comparison/live-link flows.
* Public scraper parsers (Amazon, eBay, Etsy, Shopify) against HTML fixtures.
* Cross-store matching: equivalents merge; storage variants and accessories do not.
* Albert RAG: knowledge (English + Roman Urdu), site trends, scraped products, honest
  “unknown” answer.
* Analytics writer and the enriched admin endpoints (logs, activity, trends,
  most-searched, categories) plus `/meta` dynamic categories.

---

## 9. Manual smoke checklist

| Area | Check |
|------|-------|
| Home | Hero search returns scraped offers; catalogue is shown separately. |
| Compare | 2–3 product links build a side-by-side table with best price + Smart Score. |
| Albert | Opens as “Albert AI Assistant”; answers site questions in English and Roman Urdu; links products; says “I don’t know” for unknown products/prices. |
| Admin → Logs | Type/status/keyword/date filters and pagination work; scraping rows appear after a search. |
| Admin → Activity | Date filters and event links work. |
| Admin → Trends | Daily/weekly charts, brands, stores, trending and most-compared render from real data. |
| Admin → Most Searched | Combos, counts, last searched, category and top stores render. |
| Admin → Categories | Scraped counts, brands and average price show alongside catalogue counts. |
| Admin → Database | 23 tables, schema 5, backup download works. |
| API | `GET /api/health` → `ok:true`, `schema:5`; `GET /api/scrape/status` lists four sources. |
