// One entry point for the 4 live stores: Amazon, eBay, Etsy, Shopify  (+ generic web-page fallback)
import * as amazon from './amazon.js';
import * as ebay from './ebay.js';
import * as etsy from './etsy.js';
import * as shopify from './shopify.js';
import { fetchPageOffer } from './generic.js';
import { scrapeSearch } from '../scrapers/index.js';
import { fetchPublic } from '../net.js';
import { similarity, cleanTitle, words } from '../text.js';
import { sameItem, modelsOf } from '../matching.js';
import { toPKR } from '../fx.js';
import { now } from '../util.js';
import { cfg } from '../settings.js';

export const PROVIDERS = { amazon, ebay, etsy, shopify };
export const PLATFORM_IDS = Object.keys(PROVIDERS);

const DEEPLINK = {
  amazon: (q) => `https://${cfg('AMAZON_MARKETPLACE') || 'www.amazon.com'}/s?k=${encodeURIComponent(q)}`,
  ebay: (q) => `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(q)}`,
  etsy: (q) => `https://www.etsy.com/search?q=${encodeURIComponent(q)}`,
  shopify: () => '',
};

export function status() {
  return PLATFORM_IDS.map((id) => {
    const m = PROVIDERS[id].meta;
    const configured = m.configured();
    return {
      id, name: m.name, configured,
      mode: configured ? m.mode : (['ebay', 'etsy'].includes(id) ? 'official API required (public search disallowed)' : 'public page search (optional API key not set)'),
      scraped: !configured && !['ebay', 'etsy'].includes(id),
    };
  });
}

/** Detect which store a URL belongs to and pull out the product id. */
export function detect(raw) {
  let u; try { u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const full = u.toString();
  if (/(^|\.)amazon\.[a-z.]+$/.test(host) || ['amzn.to', 'a.co', 'amzn.com', 'amzn.eu'].includes(host)) return { platform: 'amazon', id: amazon.parseUrl(full), url: full, short: !/amazon\./.test(host) };
  if (/(^|\.)ebay\.[a-z.]+$/.test(host) || host === 'ebay.us') return { platform: 'ebay', id: ebay.parseUrl(full), url: full, short: host === 'ebay.us' };
  if (/(^|\.)etsy\.com$/.test(host)) return { platform: 'etsy', id: etsy.parseUrl(full), url: full };
  if (host.endsWith('.myshopify.com') || /\/products\/[^/]+/.test(u.pathname)) return { platform: 'shopify', id: shopify.parseProductUrl(full)?.handle || null, url: full };
  return { platform: 'web', id: null, url: full };
}

const finish = (o) => ({ icon: '', shipping: o.shipping || '—', ...o, live: true, source: o.source || 'api', source_url: o.source_url || o.url, fetched_at: now() });

/** Live search results must be actionable: a real price and an absolute product link. */
const usable = (o) => !!o && Number(o.price) > 0 && /^https?:\/\//i.test(String(o.url || ''));

function slugTitle(url) {
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean);
    const cand = parts.find((p) => /[a-z]{3,}-[a-z]{3,}/i.test(p)) || '';
    return decodeURIComponent(cand).replace(/[-_]+/g, ' ').trim();
  } catch { return ''; }
}

/** Link -> one live offer. Never throws for "site blocked" cases: returns a partial offer instead. */
export async function resolveUrl(raw) {
  raw = String(raw || '').trim();
  if (!/^https?:\/\//i.test(raw) && !/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#]|$)/i.test(raw)) throw Object.assign(new Error('That does not look like a product link. Paste the full URL, e.g. https://www.amazon.com/dp/…'), { status: 400 });
  let d = detect(raw);
  if (!d) throw Object.assign(new Error('That does not look like a valid link.'), { status: 400 });
  if (d.short) {                                       // expand amzn.to / ebay.us short links
    try { const r = await fetchPublic(d.url, { timeout: 6000, maxBytes: 20_000 }); d = detect(r.url) || d; } catch { /* keep original */ }
  }
  const P = PROVIDERS[d.platform];
  const notes = [];
  let offer = null;

  if (P && P.meta.configured() && d.platform !== 'shopify') {
    try { offer = await P.fetchByUrl(d.url); } catch (e) { notes.push(`${P.meta.name} API: ${e.message}`); }
  }
  if (!offer && d.platform === 'shopify') {
    try { offer = await shopify.fetchByUrl(d.url); } catch (e) { notes.push(e.message); }
  }
  if (!offer) {
    try {
      const p = await fetchPageOffer(d.url);
      offer = {
        platform: P?.meta.name || new URL(d.url).hostname.replace(/^www\./, ''), title: p.title, brand: p.brand, image: p.image,
        price: p.price || 0, currency: p.currency || 'USD', rating: p.rating ?? null, review_count: p.review_count || 0,
        availability: p.availability || 'unknown', url: p.url, description: p.description, source: 'page', external_id: d.id || '',
      };
    } catch (e) { notes.push(e.message); }
  }
  if (!offer || !offer.title) {                         // last resort: show what we can infer from the link itself
    offer = { platform: P?.meta.name || new URL(d.url).hostname.replace(/^www\./, ''), title: slugTitle(d.url) || `${P?.meta.name || 'Product'} item ${d.id || ''}`.trim(), image: '', price: 0, currency: 'USD', url: d.url, source: 'link', external_id: d.id || '', availability: 'unknown' };
  }
  const o = finish(offer);
  o.partial = !(o.price > 0);
  return { offer: o, platform: d.platform, notes };
}

/** Search the chosen platforms in parallel. Pass `db` to persist scraped results and health logs. */
export async function searchLive(query, ids = PLATFORM_IDS, db = null) {
  const q = String(query || '').trim().slice(0, 120);
  const chosen = ids.filter((i) => PROVIDERS[i]);
  const notes = {};
  const configured = chosen.filter((id) => PROVIDERS[id].meta.configured());
  // eBay and Etsy explicitly disallow automated search-result scraping in their robots.txt.
  // Never retry those public pages: use their official APIs when configured, otherwise
  // return an honest setup message plus a user-openable store search link.
  const fallbackIds = chosen.filter((id) => !PROVIDERS[id].meta.configured() && !['ebay', 'etsy'].includes(id));

  // Stores without an API key fall back to the public HTML scrapers. Run them
  // in ONE scrapeSearch() call so its global concurrency cap and cache apply.
  const fallback = new Map();
  for (const id of chosen.filter((x) => ['ebay', 'etsy'].includes(x) && !PROVIDERS[x].meta.configured())) {
    fallback.set(id, []);
    notes[id] = { ok: false, configured: false, scraped: false, count: 0, deeplink: DEEPLINK[id](q), error: `${PROVIDERS[id].meta.name} API credentials are required for in-app results; public automated search is disallowed. Open the store search link instead.` };
  }
  if (fallbackIds.length) {
    try {
      const scraped = await scrapeSearch(q, fallbackIds, { db });
      for (const id of fallbackIds) {
        const items = scraped.bySource?.[id] || [];
        fallback.set(id, items);
        const base = scraped.notes?.[id] || {};
        notes[id] = { ...base, configured: false, scraped: true, count: items.length, deeplink: DEEPLINK[id](q) || base.deeplink || '', error: items.length ? undefined : base.error || 'No offers on the public search page.' };
      }
    } catch (e) {
      for (const id of fallbackIds) {
        fallback.set(id, []);
        notes[id] = { ok: false, configured: false, scraped: true, count: 0, deeplink: DEEPLINK[id](q), error: String(e.message || e).slice(0, 180) };
      }
    }
  }

  const results = await Promise.allSettled(configured.map(async (id) => {
    const items = (await PROVIDERS[id].search(q)).filter(usable);
    notes[id] = { ok: items.length > 0, configured: true, count: items.length, deeplink: DEEPLINK[id](q), error: items.length ? undefined : 'The store API returned no offers.' };
    return items;
  }));
  const byId = new Map(results.map((r, i) => [configured[i], r]));

  const offers = [];
  const shown = {};
  for (const id of chosen) {
    const r = byId.get(id);
    let items = null;
    if (r) {
      if (r.status === 'fulfilled') items = r.value;
      else notes[id] = { ok: false, configured: true, count: 0, deeplink: DEEPLINK[id](q), error: String(r.reason?.message || r.reason).slice(0, 200) };
    } else {
      items = fallback.get(id) || [];
    }
    if (items) {
      const ranked = items.map((o) => ({ offer: finish(o), score: similarity(q, o.title) }));
      // Avoid unrelated listings (e.g. a title containing only the word 'Air'
      // for a search for 'MacBook Air M3'). Model tokens must agree whenever
      // the query contains a model code, and weak lexical matches are hidden.
      const queryHasModel = modelsOf(q).length > 0;
      const picked = ranked.filter(({ offer, score }) => usable(offer) && (score >= 0.35 || (queryHasModel && sameItem({ title: q }, offer))) && (!queryHasModel || sameItem({ title: q }, offer)))
        .sort((a, b) => b.score - a.score).slice(0, 5).map(({ offer, score }) => ({ ...offer, match: Math.round(score * 100) }));
      picked.forEach((o) => offers.push(o));
      shown[id] = picked.length;
    }
  }
  // The UI chip must state exactly how many offers it is showing; keep the
  // total found under `found` so admins can still see the wider result set.
  for (const id of chosen) {
    const n = notes[id];
    if (n) {
      n.found = n.count || 0;
      n.count = shown[id] ?? 0;
      if (n.ok && n.count === 0) { n.ok = false; n.error = 'The store returned listings, but none matched the searched product closely enough.'; }
    }
  }
  return { query: q, offers, notes };
}

/** An accessory (cover, case, stand…) costs a fraction of the real product - never treat those as the same item */
export function priceClose(a, b) {
  const x = toPKR(a.price, a.currency), y = toPKR(b.price, b.currency);
  if (!x || !y) return true;
  const r = x / y; return r >= 0.4 && r <= 2.5;
}

/** Group live offers into comparable "products" (same product on different stores merges into one row) */
export function groupOffers(offers) {
  const groups = [];
  for (const o of offers) {
    const g = groups.find((x) => x.offers.every((y) => y.platform !== o.platform) && sameItem({ title: x.name, brand: x.brand }, o) && priceClose(x.offers[0], o));
    if (g) g.offers.push(o); else groups.push({ name: o.title, brand: o.brand, image: o.image, offers: [o] });
  }
  return groups;
}

export function liveToComparable(g) {
  const offers = g.offers.slice().sort((a, b) => toPKR(a.price, a.currency) - toPKR(b.price, b.currency));
  const best = offers[0];
  return {
    key: `x${Math.abs([...(best.url || best.title)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7))}`, kind: 'live', name: g.name, brand: g.brand || best.brand || '',
    image: g.image || offers.find((o) => o.image)?.image || '', description: best.description || '', rating: best.rating ?? offers.find((o) => o.rating)?.rating ?? null,
    review_count: best.review_count || 0, url: best.url, offers,
  };
}

export { cleanTitle, words };
