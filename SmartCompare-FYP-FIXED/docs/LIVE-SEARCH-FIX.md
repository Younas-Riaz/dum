# Live search fixes

## What changed

- SQLite now binds PostgreSQL-style numbered parameters through stable named parameters. This fixes the SQLite `column index out of range` failure during schema initialization and writes.
- eBay and Etsy public search-result scraping is no longer attempted when API credentials are missing. Their search paths disallow automated access in `robots.txt`; the API is required for in-app results.
- Live results are filtered for close title similarity. When a query contains a model identifier (for example `WH-1000XM5` or `M3`), the returned listing must agree on the model identifier. This suppresses accessories and unrelated products.
- Store result counts now reflect the number of offers actually shown, and a store that returns only unrelated listings receives an explanatory note.
- Amazon public-page scraping now preserves the final fetch/parse failure so the UI and logs can show a useful reason instead of silently returning an empty result.
- Store status metadata distinguishes official-API-only sources from sources that can attempt public-page search.

## Credentials required for reliable live offers

Set these in Admin → API Keys (or deployment environment variables):

- Amazon: `AMAZON_CREATORS_CLIENT_ID`, `AMAZON_CREATORS_CLIENT_SECRET`, `AMAZON_PARTNER_TAG`, and the correct marketplace/version.
- eBay: `EBAY_CLIENT_ID` and `EBAY_CLIENT_SECRET`; choose the appropriate `EBAY_MARKETPLACE`.
- Etsy: `ETSY_API_KEY` (and `ETSY_SHARED_SECRET` if issued).
- Shopify: configure `SHOPIFY_STORES` with real Shopify domains you are authorized to query. Shopify storefront search only searches the configured stores; it cannot search every Shopify merchant on the internet.

No API credentials are included in this project archive. Without valid credentials, the app cannot guarantee exact live offers from those stores. It will not fabricate prices or bypass store access restrictions.

## Verification

Run `npm test` with Node.js 22.13+ to run the offline mocked test suite. The current suite passes: 274 passed, 0 failed.
