// Parse a product web page: JSON-LD (schema.org Product) first, then Open Graph / meta tags.
import { fetchPublic } from '../net.js';

const decode = (s) => String(s ?? '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&#x27;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));

export function toNumber(v) {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v).replace(/[^\d.,-]/g, '');
  if (!s) return null;
  const lastDot = s.lastIndexOf('.'), lastComma = s.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) s = lastDot > lastComma ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  else if (lastComma >= 0) s = /,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

export function parseMeta(html) {
  const meta = {};
  for (const m of html.matchAll(/<meta\s+([^>]*?)\/?>/gi)) {
    const a = {};
    for (const x of m[1].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) a[x[1].toLowerCase()] = decode(x[2] ?? x[3]);
    const key = (a.property || a.name || a.itemprop || '').toLowerCase();
    if (key && a.content !== undefined && !(key in meta)) meta[key] = a.content;
  }
  return meta;
}

export function parseJsonLd(html) {
  const out = [];
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { out.push(JSON.parse(m[1].trim())); } catch { /* ignore broken block */ }
  }
  return out;
}

function* walk(n) {
  if (Array.isArray(n)) { for (const x of n) yield* walk(x); }
  else if (n && typeof n === 'object') { yield n; if (n['@graph']) yield* walk(n['@graph']); }
}
function findProduct(blocks) {
  for (const b of blocks) for (const n of walk(b)) {
    const t = n['@type'];
    if (t === 'Product' || (Array.isArray(t) && t.includes('Product'))) return n;
  }
  return null;
}
const first = (v) => (Array.isArray(v) ? v[0] : v);
const imgOf = (v) => { const f = first(v); return typeof f === 'string' ? f : f?.url || f?.contentUrl || ''; };

export function availabilityOf(v) {
  const s = String(v || '');
  if (/InStock|OnlineOnly|LimitedAvail/i.test(s)) return /Limited/i.test(s) ? 'limited' : 'in_stock';
  if (/OutOfStock|SoldOut|Discontinued/i.test(s)) return 'out_of_stock';
  return 'unknown';
}

/** html -> partial offer (title, brand, image, price, currency, rating, ...) */
export function parseProductHtml(html) {
  const meta = parseMeta(html);
  const p = findProduct(parseJsonLd(html));
  const out = {};
  if (p) {
    out.title = decode(p.name);
    out.brand = typeof p.brand === 'string' ? p.brand : p.brand?.name || '';
    out.image = imgOf(p.image);
    out.description = decode(p.description || '').slice(0, 400);
    const ar = p.aggregateRating;
    if (ar) { out.rating = toNumber(ar.ratingValue); out.review_count = parseInt(ar.reviewCount ?? ar.ratingCount ?? 0, 10) || 0; }
    const offer = first(p.offers);
    if (offer) {
      out.price = toNumber(offer.price ?? offer.lowPrice ?? offer.priceSpecification?.price);
      out.currency = offer.priceCurrency || offer.priceSpecification?.priceCurrency;
      out.availability = availabilityOf(offer.availability);
    }
  }
  out.title = out.title || decode(meta['og:title'] || meta['twitter:title'] || (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').trim());
  out.image = out.image || meta['og:image'] || meta['twitter:image'] || '';
  out.description = out.description || meta['og:description'] || meta.description || '';
  if (out.price == null) out.price = toNumber(meta['product:price:amount'] ?? meta['og:price:amount'] ?? meta['twitter:data1']);
  out.currency = out.currency || meta['product:price:currency'] || meta['og:price:currency'] || undefined;
  return out;
}

const BLOCKED = /captcha|robot check|are you a human|access denied|enable javascript and cookies|unusual traffic|pardon our interruption|verify you are human/i;

/** Fetch the page and parse it. Throws if the site blocks us or there is nothing usable. */
export async function fetchPageOffer(url) {
  const r = await fetchPublic(url);
  if (r.status >= 400) throw new Error(`The site answered with HTTP ${r.status}`);
  const head = r.text.slice(0, 6000);
  const data = parseProductHtml(r.text);
  if (BLOCKED.test(head) && data.price == null) throw new Error('The site blocked automated access (captcha).');
  if (!data.title || /^(robot check|sorry)/i.test(data.title)) throw new Error('No product data found on that page.');
  return { ...data, url: r.url };
}
