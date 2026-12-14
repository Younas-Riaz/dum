# SmartCompare v5 — Node.js · PostgreSQL · Vercel · GitHub

Compare any product across **Amazon, eBay, Etsy, Shopify** (live public pages) — by **name, 2-3 product links, or a photo** — with a transparent **Smart Score**, smart cross-store matching, price alerts, dashboard, admin analytics, and **Albert AI Assistant** (English + Roman Urdu, grounded in real site data).

```
smartcompare/
├─ api/index.js              Vercel serverless entry (all /api/* requests)
├─ lib/
│  ├─ router.js, routes/     backend endpoints (catalogue, live, scrape, chat, admin, …)
│  ├─ scrapers/              public-page scrapers: amazon, ebay, etsy, shopify, generic, index
│  ├─ matching.js            cross-store product fingerprint + grouping
│  ├─ albert.js              Albert RAG layer (knowledge base + live site data)
│  ├─ analytics.js           first-party usage events
│  ├─ db.js + schema.js      database (PostgreSQL + SQLite), single schema source
│  ├─ nlp.js, knowledge.js   intent engine, glossary and calculators
│  ├─ settings.js (API keys), email.js, llm.js, providers/
├─ public/                   frontend SPA (vanilla ES modules, no build step)
├─ config/api-keys.js        optional place to write API keys (section 4)
├─ database/schema.sql       full PostgreSQL schema
├─ database/schema.sqlite.sql full SQLite schema
├─ docs/DATABASE.md          diagram + table list + migration notes
├─ docs/UPGRADE-v5.md        delivery notes: changes, files, migration, env vars, deploy, tests
├─ tests/                    npm test (database + API + chatbot + scrapers + matching + Albert)
├─ dev-server.js             local server only
├─ vercel.json               Vercel settings
└─ .env.example              every setting explained
```

## 1. Run on your PC

```bash
node -v          # needs Node 22.13 or newer
npm install      # only dependency: pg (PostgreSQL driver)
npm run dev      # → http://localhost:3000
```

Data is saved in `.data/smartcompare.sqlite`, so the local copy keeps users and products between restarts.

**First admin login:** `admin@smartcompare.com` / `admin123`. The site shows a warning until you change the password
(Dashboard → Settings). To start with your own admin, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` *before the first start* (see `.env.example`).

## 2. Put it online: GitHub → Vercel (+ database)

1. Push the project to GitHub. (If the files are inside a folder like `smartcompare/`, set Vercel → *Settings → Build and Deployment → Root Directory* to that folder.)
2. Vercel → **Add New → Project** → import the repo. **Framework Preset = Other.** Deploy.
3. **Database (this is what makes data permanent):** Vercel project → **Storage → Create → Neon (Postgres)** → *Connect to project* (tick Production). Vercel adds `DATABASE_URL` automatically.
4. **Settings → Environment Variables:** add `AUTH_SECRET` = any long random text.
5. **Deployments → ⋯ → Redeploy.**
6. Open `your-site.vercel.app/api/health`. You should see `"db":"postgres"` and `"ok":true`. If it shows an error text, that text tells you what is wrong.

The tables are created automatically on the first request (23 tables, schema v5). Admin → **Database** shows the status, the table list, a setup checklist and a backup button.

> No `DATABASE_URL` = *demo mode*: the site works but everything resets when Vercel restarts the function. A yellow banner tells you so.

## 3. What is new in v5

| Area | What changed |
|------|--------------|
| **Live search** | Real products scraped from public store pages — Amazon and Shopify work without a key today. eBay and Etsy currently disallow automated search paths in their `robots.txt`, so those sources return a clear fallback link (or use their optional API keys). No dummy or hardcoded search results. |
| **Scrapers** | `lib/scrapers/amazon.js`, `ebay.js`, `etsy.js`, `shopify.js`, `generic.js`, `index.js`. Extract title, image, price, currency, seller, rating, availability, URL and specs from HTML, JSON-LD, Open Graph and meta tags. |
| **Safety** | Timeouts, per-host rate limiting, 3-minute cache, concurrency cap (2), de-duplication, robots.txt check, source URL + fetch timestamp on every offer. No captcha or login-wall bypass. |
| **Smart matching** | `lib/matching.js` groups equivalent listings using brand, model code, storage/RAM, colours, accessories and text similarity. Different variants and accessories are not merged. |
| **Comparison** | Comparison page shows the actual scraped offers, the best price and the Smart Score using verified fields only. |
| **Albert AI Assistant** | Former SmartBot, now **Albert**. RAG layer (`lib/albert.js`) answers from the seeded `albert_knowledge` table and live DB data (trends, latest scraped products). English + Roman Urdu, conversation memory, product cards/links. Never invents a price or spec; says so honestly when unsure. |
| **Admin logs** | Unified log stream: searches, scraping success/failure, comparisons, chatbot, admin actions and errors, with keyword/type/status/date filters and pagination. |
| **Activity history** | New timeline of searches, product views, store fetches, comparisons, chats and admin actions, with date filters and click-through links. |
| **Trends** | Real DB-only analytics: daily and weekly searches, scraping volume, chats, sign-ups, comparisons, top categories, brands, stores, trending searches and most-compared products. Labelled as SmartCompare usage trends, not global market data. |
| **Most searched comparisons** | Popular product combinations, counts, last searched, category, top stores, comparisons by category. |
| **Dynamic categories** | Category cards get real scraped counts, trending count, brands and average price, derived from scraped products and comparison history. |
| **Database** | Six new tables: `scraped_products`, `scraped_offers`, `scraping_logs`, `source_status`, `analytics_events`, `albert_knowledge`. Existing tables and user data are preserved. Works on PostgreSQL and SQLite. |
| **Tests** | 25 database checks + 273 API/unit checks, including mocked HTML fixtures for the scrapers, matching, Albert and analytics. |

## 4. The database

Real relational tables (primary keys, foreign keys with cascade rules, unique rules, indexes) – see [`docs/DATABASE.md`](docs/DATABASE.md) for the diagram and [`database/schema.sql`](database/schema.sql).
Works on **PostgreSQL** (Neon, Vercel Postgres, Supabase) and on **SQLite** (local). Passwords are scrypt hashes; saved API keys are AES-256-GCM encrypted.

**Upgrading an existing v4 database:** no manual step. On startup `ensureSchema()` compares `settings.schema_version` with `SCHEMA_VERSION = 5` and creates the new tables with `CREATE TABLE IF NOT EXISTS`; existing rows are untouched. On PostgreSQL this runs under an advisory lock. To do it by hand, run `database/schema.sql` — it is idempotent.

Full hand-over notes (change summary, every created/modified file, migration, env vars, Vercel steps, scraping limitations and final test results): [`docs/UPGRADE-v5.md`](docs/UPGRADE-v5.md).

## 5. API keys — three ways (all optional)

| Way | How | Good for |
|-----|-----|----------|
| **Admin panel** (recommended) | Log in as admin → **API keys** → paste → *Save* → *Test connection* | No redeploy, nothing in GitHub |
| **Vercel environment variables** | Project → Settings → Environment Variables (names in `.env.example`) | Production secrets |
| **`config/api-keys.js`** | Type the keys inside the file | Private local use only. ⚠ Never commit real keys to a **public** GitHub repo |

Priority: Admin panel → environment variable → config file.

| Service | What you need |
|---------|---------------|
| **Live scraping** | **Nothing.** Amazon, eBay, Etsy and Shopify public pages are scraped without a key. |
| **Shopify** | Nothing. Product links of any Shopify store work; list stores in *SHOPIFY_STORES* to search them by name. |
| **Amazon (optional API)** | Creators API (the old PA-API 5 is retired) – Credential ID, secret, partner tag. Needs an Amazon Associates account. Without it, the public-page scraper is used. |
| **eBay (optional API)** | Browse API – App ID + Cert ID from developer.ebay.com (Production). Without it, the public-page scraper is used. |
| **Etsy (optional API)** | Open API v3 – API keystring (+ shared secret if shown). Without it, the public-page scraper is used. |
| **AI (extra chatbot power)** | **One** key is enough. **Google Gemini has a free tier** → aistudio.google.com/apikey. Also supported: Claude, Groq, OpenRouter, OpenAI. Albert works without any AI key. |

Without a key the site never invents prices: the scraper returns only what it can read from the public page, and blocked stores simply return no offers.

## 6. Live scraping rules

* Only public HTML, JSON-LD, Open Graph and meta tags are read — no paid product APIs are required.
* Every request has a timeout, a per-host throttle, a 3-minute in-memory cache and an 8-item cap per source.
* At most two sources are scraped at once.
* `robots.txt` is parsed per user-agent group (Allow beats Disallow on the longest match); a disallowed search page is skipped.
* Every saved offer keeps `source_url` and `fetched_at`.
* A captcha, login wall or challenge page is treated as a failed scrape (logged), never bypassed.
* Amazon/Shopify search can use permitted public endpoints where available; Amazon may still block or omit prices on server IPs, so configure Amazon Creators API for reliable in-app offers. eBay/Etsy disallow automated search-result scraping in `robots.txt`; add their official API credentials for in-app offers, otherwise SmartCompare shows a direct store-search link. The app never bypasses robots.txt, captchas or login walls. Live results are filtered for close product/model matches to avoid unrelated listings and accessories.

## 7. Compare by 2-3 links

*Compare → Product link*: paste 2 or 3 links (Amazon, eBay, Etsy, Shopify, or any product page). They are read and put into one side-by-side table automatically.
With one link the site also finds the same product on the other stores. If a shop blocks automatic reading, type the price in the card and it joins the table.

## 8. Login rules

* Email: strict syntax check as you type, Gmail rules (6-30 letters/numbers before `@gmail.com`, no leading/double dots), typo help (`gmial.com` → *Did you mean gmail.com?*), disposable addresses blocked, and a DNS check that the domain can really receive mail. `a.b@gmail.com`, `ab@gmail.com` and `ab+shop@gmail.com` are the same Gmail account, so duplicates are impossible.
* Password: 8+ characters with a letter and a number; very common passwords are refused.

## 9. Albert AI Assistant

Works **without any key**. Albert answers from:

1. live SmartCompare data — most-searched terms, popular comparisons, latest scraped products;
2. the trusted `albert_knowledge` table — site help, Smart Score, price sources, alerts, privacy, RAM vs storage, etc.;
3. the offline glossary and calculators — OLED, SSD vs HDD, percentages, units, currency.

It replies in English and Roman Urdu, remembers the conversation, links to product cards/comparisons, and **never invents prices or specs**. If it does not know, it says so. Adding an AI key (section 5) lets it answer general open-domain questions too.

## 10. Admin pages added/upgraded

* **Logs** — unified searches / scraping / comparisons / chatbot / admin / error stream with type, status, date-range and keyword filters.
* **Activity history** — live timeline for searches, product views, store fetches, chats, favourites, comparisons, alerts and admin actions.
* **Trends** — daily + weekly charts, top searches, trending searches, categories, brands, stores, source health and most-compared products.
* **Most searched** — popular search terms and product combinations with category, top stores and last searched.
* **Categories** — catalogue counts plus real scraped counts, brands and average price.
* **Chatbot alerts / Chatbot logs** — now branded Albert; coverage and training alerts still work.

## 11. Tests

```bash
npm test     # database (25 checks) + API/unit (273 checks); external stores are mocked
```

The suite uses mocked HTML fixtures for scraping tests only. Production searches never use test fixtures.

## 12. Troubleshooting

| Problem | Fix |
|---------|-----|
| `500 FUNCTION_INVOCATION_FAILED` on the home page | Never keep `server.js`, `app.js` or `index.js` in the repo root (the local server is `dev-server.js`). Framework Preset must be *Other*. |
| `404 NOT_FOUND` | The files are inside a sub-folder → set Root Directory (step 2). Check Deployment → *Source* shows `public/index.html`. |
| `/api/health` shows a database error | Check `DATABASE_URL` (Storage → Neon → connected to this project) and redeploy. |
| Yellow “Demo mode” banner | `DATABASE_URL` is missing (step 2). |
| Saved API keys disappeared / “Not set” | `AUTH_SECRET` was changed – saved keys are encrypted with it. Enter them again. |
| Live search shows no offers | The store may be blocking the server IP or returning a captcha. Check Admin → Logs (scraping) and Admin → Trends → source health. Try another store or add an optional API key. |

---

### Roman Urdu — jaldi guide
1. **Local:** `npm install` → `npm run dev` → `localhost:3000`. Admin: `admin@smartcompare.com` / `admin123` (foran badal dein).
2. **Online:** GitHub → Vercel (Framework **Other**) → **Storage → Neon Postgres** connect → `AUTH_SECRET` env daalein → **Redeploy**. `/api/health` par `"db":"postgres"` aana chahiye.
3. **API keys:** Admin login → **API keys** page → keys paste karein → Save → *Test connection*. Live scraping ke liye koi key zaroori nahi.
4. **Albert har sawal ka jawab de:** Admin → API keys → **Gemini** ki free key daalein (aistudio.google.com/apikey). Bina key bhi site data aur knowledge base se jawab deta hai.
5. **Compare:** Compare page → *Product link* → 2 ya 3 links paste karein → table khud ban jata hai.
6. **Email:** Gmail ki sahi spelling zaroori hai (jaise `name123@gmail.com`); galat ya fake domain accept nahi hota.
