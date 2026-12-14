// Smart cross-store matching for scraped offers.
// Uses brand + model number + storage/spec tokens + text similarity so that
// equivalents merge across stores while accessories and other variants do not.
import { normalize, sameProduct, similarity, keyWords, fuzzyEq } from './text.js';
import { toPKR } from './fx.js';

const COLOR = new Set('black white silver grey gray gold blue red green pink purple yellow beige brown navy midnight space graphite titanium natural starlight lavender orange teal mint coral'.split(' '));
const NOISE = new Set(['new', 'sealed', 'latest', 'model', 'edition', 'series', 'gen', 'generation', 'version', 'official', 'original', 'authentic', 'genuine', 'with', 'and', 'for', 'the', 'a', 'an', 'in', 'of', 'plus', 'inches', 'inch']);
const ACCESSORY = /\b(case|cover|skin|protector|sleeve|stand|holder|strap|band|charger|cable|adapter|mount|stylus|replacement|compatible)\b/i;
const KNOWN_BRANDS = ['apple', 'samsung', 'sony', 'google', 'oneplus', 'xiaomi', 'redmi', 'poco', 'realme', 'oppo', 'vivo', 'huawei', 'honor', 'nokia', 'motorola', 'nothing', 'infinix', 'tecno', 'itel', 'dell', 'hp', 'lenovo', 'asus', 'acer', 'msi', 'razer', 'microsoft', 'toshiba', 'bose', 'anker', 'jbl', 'sennheiser', 'beats', 'audio-technica', 'logitech', 'razer', 'garmin', 'fitbit', 'amazfit', 'nintendo', 'playstation', 'xbox', 'canon', 'nikon', 'fujifilm', 'panasonic', 'lg', 'philips', 'dyson'];

export const storageOf = (s) => {
  const m = normalize(s).match(/\b(\d{1,4})\s?(gb|tb)\b/);
  return m ? `${m[1]}${m[2]}` : '';
};
export const ramOf = (s) => {
  const all = [...normalize(s).matchAll(/\b(\d{1,3})\s?gb\b/g)].map((m) => Number(m[1]));
  if (all.length >= 2) return `${Math.min(...all)}gb`;
  if (/\bram\b/.test(normalize(s)) && all.length) return `${all[0]}gb`;
  return '';
};
export const colorsOf = (s) => [...new Set(normalize(s).split(' ').filter((w) => COLOR.has(w)))];

/** model-ish tokens: "wh1000xm5", "s25", "iphone16", "m3", "rtx4060" */
export const modelsOf = (s) => {
  const out = new Set();
  const text = normalize(s).replace(/[^a-z0-9]+/g, ' ');
  for (const w of text.split(' ').filter(Boolean)) {
    if (w.length >= 3 && /[a-z]/.test(w) && /\d/.test(w)) out.add(w);           // 1000xm5, s25, 128gb
    for (const m of w.matchAll(/[a-z]{1,6}\d{1,6}[a-z]{0,4}/g)) out.add(m[0]);  // wh1000xm5, rtx4060
  }
  return [...out].filter((w) => w.length >= 2 && !/^\d{4}$/.test(w));
};

export const brandOf = (o = {}) => {
  const b = normalize(o.brand || '');
  if (b) return b;
  const t = normalize(`${o.title || ''} ${o.name || ''}`);
  return KNOWN_BRANDS.find((x) => new RegExp(`(^|\\s)${x.replace('-', '[- ]')}(\\s|$)`).test(t)) || '';
};

// Coarse category inference for real scraped products (their pages rarely expose one).
const CATEGORY_WORDS = {
  smartphones: /\b(phone|phones|iphone|smartphone|galaxy|pixel|redmi|poco|oneplus|oppo|vivo|realme|infinix|tecno|nokia|motorola|xperia)\b/i,
  laptops: /\b(laptop|laptops|macbook|notebook|ultrabook|chromebook|thinkpad|vivobook|ideapad|zenbook|rog|legion|surface laptop)\b/i,
  audio: /\b(headphone|headphones|earbud|earbuds|earphone|earphones|speaker|speakers|airpods|buds|soundbar|wh-?1000|wf-?1000)\b/i,
  wearables: /\b(watch|watches|smartwatch|wearable|fitness band|tracker|fitbit|garmin|amazfit)\b/i,
  tablets: /\b(tablet|tablets|ipad|galaxy tab|matepad)\b/i,
  gaming: /\b(console|consoles|playstation|xbox|nintendo|switch|gaming|controller|dualsense)\b/i,
};

/** best-guess category slug for a scraped product title */
export function categorySlugOf(text = '') {
  const t = normalize(text);
  for (const [slug, rx] of Object.entries(CATEGORY_WORDS)) if (rx.test(t)) return slug;
  return '';
}

/** stable identity of a physical product (not a listing) */
export function fingerprint(o = {}) {
  const title = o.title || o.name || '';
  const brand = brandOf(o);
  const models = modelsOf(title).sort();
  const storage = storageOf(title);
  const ram = ramOf(title);
  const words = keyWords(title).filter((w) => !NOISE.has(w) && !COLOR.has(w) && !/^\d{1,2}$/.test(w));
  if (models.length) {
    const core = `${brand}|${models.slice(0, 3).join('-')}|${storage}`.toLowerCase();
    return `m:${core}`;
  }
  if (words.length >= 2) return `t:${brand}|${words.slice(0, 6).join('-')}|${storage}`.toLowerCase();
  return `u:${normalize(title).slice(0, 100)}`;
}

const priceClose = (a, b) => {
  const x = toPKR(Number(a.price) || 0, a.currency), y = toPKR(Number(b.price) || 0, b.currency);
  if (!x || !y) return true;
  const r = x / y; return r >= 0.45 && r <= 2.2;
};

/** are two listings the same physical product? (conservative) */
export function sameItem(a, b) {
  const ta = a.title || a.name || '', tb = b.title || b.name || '';
  if (!ta || !tb) return false;
  const ba = brandOf(a), bb = brandOf(b);
  if (ba && bb && ba !== bb) return false;
  const sa = storageOf(ta), sb = storageOf(tb);
  if (sa && sb && sa !== sb) return false;
  if (ACCESSORY.test(ta) !== ACCESSORY.test(tb)) return false;
  const ma = modelsOf(ta), mb = modelsOf(tb);
  const hit = (x, list) => list.some((y) => fuzzyEq(x, y) || x === y);
  if (ma.length && mb.length) {
    const shared = ma.filter((x) => hit(x, mb));
    if (!shared.length) return false;
    // a distinctive shared model code (e.g. 1000xm5, s25) is strong enough evidence
    if (shared.some((x) => x.length >= 5 && /\d/.test(x))) return true;
  }
  return sameProduct(ta, tb) || similarity(ta, tb) >= 0.62;
}

/** group scraped offers into one comparable per physical product */
export function groupScraped(offers = []) {
  const groups = [];
  for (const o of offers) {
    if (!o || !o.title || !(Number(o.price) > 0)) continue;
    const g = groups.find((x) => x.offers.every((y) => y.platform !== o.platform) && sameItem(x.offers[0], o) && priceClose(x.offers[0], o));
    if (g) { g.offers.push(o); if (!g.brand && o.brand) g.brand = o.brand; if (!g.image && o.image) g.image = o.image; }
    else groups.push({ name: o.title, brand: brandOf(o), image: o.image || '', offers: [o], fingerprint: fingerprint(o) });
  }
  for (const g of groups) g.fingerprint = g.fingerprint || fingerprint(g.offers[0]);
  return groups;
}
