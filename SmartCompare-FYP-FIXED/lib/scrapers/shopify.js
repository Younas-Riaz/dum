// Shopify storefront scraper: any public Shopify store, no API key.
// Uses the public /search/suggest.json endpoint plus each product's /products/<handle>.js
import { fetchPublic } from '../net.js';
import { absUrl, toNumber, dedupe, HEADERS, throttle } from './generic.js';

export const meta = { id: 'shopify', name: 'Shopify', mode: 'public storefront', configured: () => true };

export function stores() {
  const raw = process.env.SHOPIFY_STORES || 'allbirds.com,gymshark.com,colourpop.com';
  return raw.split(',').map((s) => s.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '')).filter(Boolean).slice(0, 4);
}

const curCache = new Map();
async function currencyOf(host) {
  if (curCache.has(host)) return curCache.get(host);
  let cur = 'USD';
  try { const r = await fetchPublic(`https://${host}/meta.json`, { timeout: 4000, maxBytes: 200_000, headers: HEADERS }); cur = JSON.parse(r.text)?.currency || 'USD'; } catch { /* default */ }
  curCache.set(host, cur);
  return cur;
}

export function mapSuggest(host, res, currency, pageUrl) {
  const list = res?.resources?.results?.products || res?.resources?.results?.suggestions || [];
  return list.map((p) => {
    const url = absUrl(p.url || (p.handle ? `/products/${p.handle}` : ''), `https://${host}`);
    return {
      platform: host.replace(/\..*$/, '') ? host : 'Shopify', title: p.title || p.name || '', brand: p.vendor || '', image: absUrl(p.image || p.featured_image || '', `https://${host}`),
      price: toNumber(p.price), currency, rating: null, review_count: 0, availability: p.available === false ? 'out_of_stock' : 'in_stock',
      url, seller: p.vendor || host, condition: 'New', source: 'scrape', source_url: url || pageUrl, fetched_at: new Date().toISOString(),
    };
  }).filter((o) => o.title && Number(o.price) > 0 && /^https?:\/\//i.test(o.url));
}

export async function searchOnStore(host, query) {
  await throttle('shopify');
  const [currency, r] = await Promise.all([
    currencyOf(host),
    fetchPublic(`https://${host}/search/suggest.json?q=${encodeURIComponent(String(query).slice(0, 120))}&resources[type]=product&resources[limit]=8`, { timeout: 8000, maxBytes: 300_000, headers: HEADERS }),
  ]);
  if (r.status >= 400) throw new Error(`Shopify store answered HTTP ${r.status}`);
  let data = null; try { data = JSON.parse(r.text); } catch { throw new Error('Unexpected response from Shopify store.'); }
  return dedupe(mapSuggest(host, data, currency, r.url)).slice(0, 8).map((o) => ({ ...o, platform: host }));
}

export async function search(query, hosts = stores()) {
  const out = [];
  for (const host of hosts) {
    try { out.push(...await searchOnStore(host, query)); } catch { /* one store failing must not break the rest */ }
  }
  return dedupe(out).slice(0, 8);
}

/** Read a product page from a Shopify store directly (public JSON endpoint). */
export async function productFromUrl(url) {
  const u = new URL(url);
  const m = u.pathname.match(/\/products\/([^/?#]+)/);
  if (!m) return null;
  const host = u.hostname;
  const currency = await currencyOf(host);
  const r = await fetchPublic(`https://${host}/products/${m[1]}.js`, { timeout: 7000, maxBytes: 300_000, headers: HEADERS });
  if (r.status >= 400) return null;
  const p = JSON.parse(r.text);
  return {
    platform: host, title: p.title, brand: p.vendor || '', image: absUrl(p.featured_image || p.images?.[0] || '', `https://${host}`),
    price: toNumber(p.price != null ? p.price / 100 : p.variants?.[0]?.price / 100), currency, rating: null, review_count: 0,
    availability: p.available === false ? 'out_of_stock' : 'in_stock', url, seller: p.vendor || host, condition: 'New',
    source: 'scrape', source_url: url, fetched_at: new Date().toISOString(),
  };
}