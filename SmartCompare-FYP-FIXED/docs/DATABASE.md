# SmartCompare database

23 relational tables. The structure is defined once in `lib/schema.js`; the app creates the tables itself on the first start
(PostgreSQL on Vercel/Neon, or a local SQLite file for development). The ready-made SQL is in [`database/schema.sql`](../database/schema.sql)
(PostgreSQL) and [`database/schema.sqlite.sql`](../database/schema.sqlite.sql) (SQLite) — you can also paste them into the Neon / Supabase **SQL Editor**.

## Upgrading from v4 (schema 4 → 5)

No manual step is required. `ensureSchema()` compares `settings.schema_version` with `SCHEMA_VERSION` and adds the six new
tables (`scraped_products`, `scraped_offers`, `scraping_logs`, `source_status`, `analytics_events`, `albert_knowledge`) with
`CREATE TABLE IF NOT EXISTS`. Existing rows (users, products, comparisons, chat history, settings) are never touched.
On PostgreSQL migration runs under an advisory lock so two serverless instances cannot race. To upgrade by hand, run
`database/schema.sql` (it is idempotent); the seed loop then fills `albert_knowledge` on the next start.

## Diagram

```mermaid
erDiagram
  users ||--o{ favorites : saves
  users ||--o{ tracking : "sets price alert"
  users ||--o{ notifications : receives
  users ||--o{ comparisons : saves
  users ||--o{ subscriptions : buys
  users ||--o{ payments : pays
  users ||--o{ search_history : searches
  users ||--o{ chat_messages : chats
  users ||--o{ admin_logs : "admin actions"
  users ||--o{ analytics_events : "produces"
  categories ||--o{ products : contains
  products ||--o{ product_specs : has
  products ||--o{ product_sources : "sold by stores"
  product_sources ||--o{ price_history : "price over time"
  products ||--o{ favorites : "saved as"
  products ||--o{ tracking : "tracked in"
  subscriptions ||--o{ payments : "paid by"
  scraped_offers ||--o{ scraped_products : "belongs to"

  users { int id PK
    text name
    text email
    text email_key UK "gmail dots and +tag removed"
    text password "scrypt hash"
    text role "user | admin"
    text plan "free | basic | premium"
    bool is_active }
  categories { int id PK
    text name
    text slug UK }
  products { int id PK
    text name
    int category_id FK
    real rating
    int views
    bool is_active }
  product_sources { int id PK
    int product_id FK
    text platform
    real price
    text currency }
  price_history { int id PK
    int source_id FK
    text recorded_on
    real price }
  scraped_products { int id PK
    text fingerprint UK
    text name
    text source
    real price
    text currency
    text url
    timestamp fetched_at }
```

## Tables

| Table | Purpose |
|-------|---------|
| `users` | Accounts. `email_key` is unique so `a.b@gmail.com` and `ab+x@gmail.com` cannot create two accounts. |
| `categories` | Product categories. A category that still has products cannot be deleted (`RESTRICT`). |
| `products` | Catalogue products added by the admin. |
| `product_specs` | Specification rows (key / value) of a product. |
| `product_sources` | Price of a product in each store. Unique per product + store. |
| `price_history` | Price points over time (price chart). |
| `favorites` | Saved products. Unique per user + product. |
| `tracking` | Price alerts (target price). Unique per user + product. |
| `notifications` | In-app notifications. |
| `search_history` | Searches, shown in the dashboard and admin charts. |
| `comparisons` | Saved comparisons. Live (Amazon/eBay/…) items are kept in the `items` JSON column. |
| `contacts` | Contact-form messages. |
| `subscriptions`, `payments` | Plans and (sandbox) payments. No card data is stored. |
| `chat_messages` | Chatbot conversation log (admin → Chatbot logs). |
| `admin_logs` | Audit trail of admin actions. |
| `settings` | Key/value settings. **API keys are stored encrypted** (AES-256-GCM, key derived from `AUTH_SECRET`). |
| `scraped_products` | One row per real product found by the public-page scrapers. `fingerprint` is unique, so re-scraping updates instead of duplicating. Stores the store source URL and fetch time. |
| `scraped_offers` | Per-store offers that belong to a scraped product (price, seller, condition, availability, URL, fetch time). |
| `scraping_logs` | Every scrape attempt: source, query/URL, status (`ok` / `empty` / `failed`), item count, duration, error. Powers admin → Logs and source health. |
| `source_status` | Latest health per store source (`ok`, last success, last error, checked at). |
| `analytics_events` | First-party usage events (live search, product view, comparison, chat, Albert answer). Used only for SmartCompare trends. |
| `albert_knowledge` | Trusted Q&A rows for the Albert AI Assistant (English + Roman Urdu). Answers come only from these rows or live site data. |

## Rules enforced by the database

* Foreign keys with `ON DELETE CASCADE`: deleting a user removes their favourites, alerts, notifications and saved comparisons; deleting a product removes its specs, store prices, history, favourites and alerts.
* `payments`, `search_history`, `chat_messages`, `admin_logs` and `analytics_events` keep their rows when a user is deleted (`ON DELETE SET NULL`).
* `CHECK` rules for `role`, `plan`, message `status` and chat `role`.
* Unique rules: one account per email key, one favourite/alert per user + product, one `scraped_products.fingerprint`, one `source_status.source`.
* Indexes on every foreign key, on `scraped_products(source, fetched_at)`, `scraped_offers(product_id)`, `scraping_logs(source, fetched_at)`, `analytics_events(type, created_at)` and the columns used for filtering.

## Backup

Admin → **Database** → *Download backup (JSON)* exports every table (password hashes and API keys are left out).
