// Scraper orchestration: parallel public-page search with rate limits,
// caching, concurrency caps, de-duplication and per-source health logging.
import * as amazon from './amazon.js';
import * as ebay from './ebay.js';
import * as etsy from './etsy.js';
import * as shopify from './shopify.js';
import { fingerprint, categorySlugOf } from '../matching.js';
import { now, isDuplicate } from '../util.js';

export const SCRAPERS = { amazon, ebay, etsy, shopify };
export const SOURCE_IDS = Object.keys(SCRAPERS);

export function status() {
  return SOURCE_IDS.map((id) => ({ id, name: SCRAPERS[id].meta.name, mode: SCRAPERS[id].meta.mode, configured: true }));
}

const CONCURRENCY = 2;

/** run async tasks with a concurrency cap */
async function pool(items, limit, fn) {
  const out = new Array(items.length); let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  });
  await Promise.all(workers);
  return out;
}

const isHttpUrl = (u) => { try { const x = new URL(String(u)); return x.protocol === 'http:' || x.protocol === 'https:'; } catch { return false; } };

/**
 * Every offer that leaves the scraper layer must be usable: a real title,
 * a price greater than zero and an absolute http(s) product URL. This is the
 * single guarantee the UI, persistence and comparison code rely on.
 */
function cleanOffer(o) {
  if (!o) return null;
  const price = Number(o.price) || 0;
  const url = isHttpUrl(o.url) ? String(o.url) : '';
  if (!String(o.title || '').trim() || !(price > 0) || !url) return null;
  return { ...o, title: String(o.title).trim(), price, url, source_url: isHttpUrl(o.source_url) ? String(o.source_url) : url };
}

async function recordSource(db, source, ok, items, error) {
  if (!db) return;
  try {
    const rows = await db.list('sourceStatus', { source });
    const prev = rows[0];
    if (prev) {
      await db.update('sourceStatus', prev.id, {
        ok, last_check: now(), last_error: ok ? '' : String(error || '').slice(0, 240),
        last_success: ok ? now() : prev.last_success, failures: (prev.failures || 0) + (ok ? 0 : 1), successes: (prev.successes || 0) + (ok ? 1 : 0),
        note: ok ? `${items} offers` : 'blocked / no data',
      });
    } else {
      await db.insert('sourceStatus', { source, ok, last_check: now(), last_success: ok ? now() : null, last_error: ok ? '' : String(error || '').slice(0, 240), failures: ok ? 0 : 1, successes: ok ? 1 : 0, note: ok ? `${items} offers` : 'blocked / no data' });
    }
  } catch { /* health logging must never break a search */ }
}

async function persist(db, items, query) {
  if (!db || !items.length) return;
  for (const o of items.slice(0, 24)) {
    try {
      const fp = fingerprint(o);
      const existing = await db.list('scraped', { fingerprint: fp });
      const row = {
        fingerprint: fp, name: String(o.title || '').slice(0, 220), brand: String(o.brand || '').slice(0, 80), category: o.category || categorySlugOf(o.title || ''),
        image: o.image || '', price: Number(o.price) || 0, currency: o.currency || 'USD', seller: o.seller || '', rating: o.rating ?? null,
        review_count: Number(o.review_count) || 0, availability: o.availability || 'unknown', condition: o.condition || '',
        url: o.url || '', source_url: o.source_url || o.url || '', source: o.platform || '', query, specs: o.specs || [], fetched_at: o.fetched_at || now(), updated_at: now(),
      };
      if (existing[0]) await db.update('scraped', existing[0].id, row);
      else await db.insert('scraped', row);
      const offer = {
        fingerprint: fp, platform: o.platform || '', title: String(o.title || '').slice(0, 200), price: Number(o.price) || 0, currency: o.currency || 'USD',
        seller: o.seller || '', rating: o.rating ?? null, review_count: Number(o.review_count) || 0, availability: o.availability || 'unknown',
        url: o.url || '', source_url: o.source_url || o.url || '', fetched_at: o.fetched_at || now(),
      };
      const prev = await db.list('offers', { fingerprint: fp, platform: offer.platform });
      if (prev[0]) { if (Number(prev[0].price) !== offer.price) await db.update('offers', prev[0].id, offer); }
      else await db.insert('offers', offer);
    } catch (e) { if (!isDuplicate(e)) { /* ignore persistence errors on a live request */ } }
  }
}

const cache = new Map();
const TTL = 3 * 60 * 1000;

/**
 * Search public store pages. Returns { query, offers, notes, sources }.
 * `notes[id]` mirrors the live API shape used by the UI.
 */
export async function scrapeSearch(query, ids = SOURCE_IDS, { db, limit = 8 } = {}) {
  const q = String(query || '').trim().slice(0, 120);
  const chosen = (ids || []).filter((i) => SCRAPERS[i]);
  const list = chosen.length ? chosen : SOURCE_IDS;
  const key = `${list.join(',')}|${q.toLowerCase()}`;
  if (cache.has(key) && Date.now() - cache.get(key).at < TTL) {
    const hit = cache.get(key).value;
    return { ...hit, cached: true };
  }

  const notes = {};
  const started = Date.now();
  const runs = await pool(list, CONCURRENCY, async (id) => {
    const t0 = Date.now();
    try {
      const items = (await SCRAPERS[id].search(q)).map(cleanOffer).filter(Boolean).slice(0, limit);
      notes[id] = { ok: items.length > 0, configured: true, count: items.length, deeplink: deeplink(id, q), error: items.length ? undefined : 'No offers on the public search page.' };
      if (db) { try { await db.insert('scrapeLogs', { source: id, query: q, url: deeplink(id, q), status: items.length ? 'ok' : 'empty', items: items.length, error: '', duration_ms: Date.now() - t0 }); } catch { /* ignore */ } }
      await recordSource(db, id, items.length > 0, items.length, items.length ? '' : 'no offers');
      return items;
    } catch (e) {
      notes[id] = { ok: false, configured: true, count: 0, deeplink: deeplink(id, q), error: String(e.message || e).slice(0, 180) };
      if (db) { try { await db.insert('scrapeLogs', { source: id, query: q, url: deeplink(id, q), status: 'failed', items: 0, error: String(e.message || e).slice(0, 240), duration_ms: Date.now() - t0 }); } catch { /* ignore */ } }
      await recordSource(db, id, false, 0, e.message);
      return [];
    }
  });

  const offers = runs.flat();
  const bySource = Object.fromEntries(list.map((id, i) => [id, runs[i] || []]));
  await persist(db, offers, q);
  const value = { query: q, offers, bySource, notes, sources: list, duration_ms: Date.now() - started };
  cache.set(key, { at: Date.now(), value });
  return value;
}

function deeplink(id, q) {
  const e = encodeURIComponent(q);
  return {
    amazon: `https://www.amazon.com/s?k=${e}`,
    ebay: `https://www.ebay.com/sch/i.html?_nkw=${e}`,
    etsy: `https://www.etsy.com/search?q=${e}`,
    shopify: `https://www.google.com/search?q=${e}+shopify+store`,
  }[id] || '';
}

export { scrapeProductPage } from './generic.js';
export { clearCache } from './generic.js';
