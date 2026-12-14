// Shopify: works with ANY public store, no API key (uses public storefront endpoints).
import { fetchPublic } from '../net.js';
import { cfg } from '../settings.js';
import { toNumber } from './generic.js';

const currencyCache = new Map();
async function currencyOf(host) {
  if (currencyCache.has(host)) return currencyCache.get(host);
  let cur = 'USD';
  try { cur = JSON.parse((await fetchPublic(`https://${host}/meta.json`, { timeout: 4000, maxBytes: 300_000 })).text).currency || 'USD'; } catch { /* default */ }
  currencyCache.set(host, cur);
  return cur;
}
const fixImg = (u) => (!u ? '' : String(u).startsWith('//') ? `https:${u}` : String(u));

export const stores = () => (cfg('SHOPIFY_STORES') || 'allbirds.com,gymshark.com,colourpop.com').split(',').map((s) => s.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '')).filter(Boolean).slice(0, 4);

export const meta = { id: 'shopify', name: 'Shopify', configured: () => true, mode: 'public storefront (no key)' };

export function parseProductUrl(raw) {
  try {
    const u = new URL(raw);
    const m = u.pathname.match(/\/products\/([^/?#]+)/i);
    return m ? { host: u.hostname, handle: decodeURIComponent(m[1]) } : null;
  } catch { return null; }
}

export function fromProductJs(j, host, currency = 'USD') {
  const vs = j.variants || [];
  const avail = vs.filter((v) => v.available);
  const cents = avail.length ? Math.min(...avail.map((v) => Number(v.price))) : Number(j.price ?? vs[0]?.price ?? 0);
  const cmp = Number(j.compare_at_price ?? vs[0]?.compare_at_price ?? 0);
  return {
    platform: 'Shopify', title: j.title, brand: j.vendor || '', image: fixImg(j.featured_image || j.images?.[0]),
    price: cents / 100, original_price: cmp > cents ? cmp / 100 : 0, currency,
    availability: j.available === false ? 'out_of_stock' : 'in_stock', seller: host.replace(/^www\./, ''),
    url: `https://${host}/products/${j.handle}`, external_id: String(j.id || j.handle), description: String(j.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400),
  };
}

export async function fetchByUrl(raw) {
  const p = parseProductUrl(raw);
  if (!p) throw new Error('Not a Shopify product link (expected /products/<handle>).');
  const [res, currency] = await Promise.all([fetchPublic(`https://${p.host}/products/${encodeURIComponent(p.handle)}.js`, { timeout: 7000 }), currencyOf(p.host)]);
  let j; try { j = JSON.parse(res.text); } catch { throw new Error('This website does not look like a Shopify store.'); }
  if (!j || !j.variants) throw new Error('This website does not look like a Shopify store.');
  return fromProductJs(j, p.host, currency);
}

export async function search(q) {
  const list = stores();
  const per = await Promise.allSettled(list.map(async (host) => {
    const url = `https://${host}/search/suggest.json?q=${encodeURIComponent(q)}&resources[type]=product&resources[limit]=4`;
    const r = await fetchPublic(url, { timeout: 6000 });
    if (r.status >= 400) throw new Error(`${host}: HTTP ${r.status}`);
    const items = JSON.parse(r.text)?.resources?.results?.products || [];
    const currency = await currencyOf(host);
    return items.map((p) => ({
      platform: 'Shopify', title: p.title, brand: p.vendor || '', image: fixImg(p.image || p.featured_image?.url),
      price: toNumber(p.price) || 0, original_price: toNumber(p.compare_at_price_max) || 0, currency,
      availability: p.available === false ? 'out_of_stock' : 'in_stock', seller: host.replace(/^www\./, ''),
      url: new URL(String(p.url || '').split('?')[0] || '/', `https://${host}`).toString(), external_id: String(p.id || p.handle || p.url),
    }));
  }));
  const ok = per.filter((x) => x.status === 'fulfilled').flatMap((x) => x.value);
  if (!ok.length && per.every((x) => x.status === 'rejected')) throw new Error(per[0].reason?.message || 'No Shopify store answered');
  return ok.filter((o) => o.price > 0);
}

export const ping = async () => { const list = stores(); if (!list.length) throw new Error('No stores listed'); const r = await fetchPublic(`https://${list[0]}/meta.json`, { timeout: 6000, maxBytes: 100_000 }); if (r.status >= 400) throw new Error(`${list[0]} answered HTTP ${r.status}`); return `${list[0]} is reachable`; };
