// Smart Score engine: price 35% + rating 30% + reviews 15% + discount 10% + shipping 10%
import { toPKR } from './fx.js';
import { clamp, round } from './util.js';

export const WEIGHTS = { price: 35, rating: 30, reviews: 15, discount: 10, shipping: 10 };
const label = (s) => (s >= 85 ? 'Excellent' : s >= 70 ? 'Good' : 'Fair');
const color = (s) => (s >= 85 ? '#16a34a' : s >= 70 ? '#d97706' : '#64748b');
const isFree = (s) => /^(free|0|pkr 0|\$0)/i.test(String(s || '').trim());
const priceScore = (p, min) => clamp(100 - (p / min - 1) * 250, 0, 100);
const reviewScore = (n) => clamp((Math.log10(1 + Math.max(0, Number(n) || 0)) / Math.log10(1 + 20000)) * 100, 0, 100);

/** Make sure an offer has every field the UI expects */
export function normOffer(o) {
  const price = Number(o.price) || 0;
  const original = Number(o.original_price) || 0;
  const currency = o.currency || 'PKR';
  return {
    platform: o.platform || 'Store', title: o.title || '', icon: o.icon || '', price, original_price: original > price ? original : 0, currency,
    price_pkr: toPKR(price, currency),
    discount_pct: original > price ? Math.round((1 - price / original) * 100) : Number(o.discount_pct) || 0,
    availability: o.availability || 'in_stock', shipping: o.shipping || '—', delivery_days: o.delivery_days || '',
    seller: o.seller || '', rating: o.rating == null ? null : Number(o.rating), review_count: Number(o.review_count) || 0,
    url: o.url || '', live: !!o.live || ['scrape', 'page', 'api', 'live'].includes(String(o.source || '')), source: o.source || 'catalog',
    source_url: o.source_url || o.url || '', fetched_at: o.fetched_at || null, condition: o.condition || '',
    history: Array.isArray(o.history) ? o.history : undefined,
  };
}

/** Score each store offer of ONE product relative to the other offers */
export function scoreOffers(rawOffers, productReviews = 0) {
  const offers = rawOffers.map(normOffer).sort((a, b) => a.price_pkr - b.price_pkr);
  if (!offers.length) return offers;
  const prices = offers.map((o) => o.price_pkr), min = Math.min(...prices), max = Math.max(...prices);
  const topRating = Math.max(...offers.map((o) => o.rating ?? 0));
  for (const o of offers) {
    const price = priceScore(o.price_pkr, min);
    const rating = o.rating == null ? 60 : (o.rating / 5) * 100;
    const reviews = reviewScore(o.review_count || productReviews);
    const discount = Math.min(100, o.discount_pct * 5);
    const shipping = o.shipping === '—' ? 60 : isFree(o.shipping) ? 100 : 50;
    const total = Math.round((price * WEIGHTS.price + rating * WEIGHTS.rating + reviews * WEIGHTS.reviews + discount * WEIGHTS.discount + shipping * WEIGHTS.shipping) / 100);
    o.is_best_price = o.price_pkr === min;
    o.is_top_rated = o.rating != null && o.rating === topRating && topRating > 0;
    const reasons = [];
    if (o.is_best_price && offers.length > 1) reasons.push('Lowest price across all stores');
    if ((o.rating ?? 0) >= 4.7) reasons.push('Exceptional customer rating');
    if (o.discount_pct >= 15) reasons.push(`${o.discount_pct}% off the original price`);
    if (isFree(o.shipping)) reasons.push('Free shipping included');
    o.score = { score: Math.min(100, total), label: label(total), color: color(total), reasons };
  }
  return offers;
}

/** Build a "comparable" (the object the compare table renders) from a catalog product */
export function comparableFromProduct(p, cat) {
  const offers = scoreOffers(p.sources || [], p.review_count);
  return {
    key: `c${p.id}`, kind: 'catalog', id: p.id, name: p.name, brand: p.brand || '', category: cat?.name || '', category_slug: cat?.slug || '',
    image: p.image, description: p.description || '', rating: p.rating, review_count: p.review_count, badge: p.badge, badge_color: p.badge_color,
    specs: p.specs || [], offers, url: `/product/${p.id}`,
  };
}

/** Validate/sanitise a "live" comparable coming from the browser */
export function sanitizeLive(x) {
  const s = (v, n = 300) => String(v ?? '').slice(0, n);
  const url = /^https?:\/\//i.test(x?.url || '') ? s(x.url, 1000) : '';
  const offers = (Array.isArray(x?.offers) ? x.offers : []).slice(0, 6).map((o) => ({
    platform: s(o.platform, 40), title: s(o.title, 200), icon: s(o.icon, 8), price: Math.max(0, Number(o.price) || 0), original_price: Math.max(0, Number(o.original_price) || 0),
    currency: s(o.currency || 'USD', 5).toUpperCase(), availability: ['in_stock', 'limited', 'out_of_stock', 'unknown'].includes(o.availability) ? o.availability : 'unknown',
    shipping: s(o.shipping, 40), seller: s(o.seller, 80), rating: o.rating == null ? null : clamp(Number(o.rating) || 0, 0, 5),
    review_count: Math.max(0, parseInt(o.review_count, 10) || 0), url: /^https?:\/\//i.test(o.url || '') ? s(o.url, 1000) : url,
    live: true, source: s(o.source || 'live', 12), source_url: /^https?:\/\//i.test(o.source_url || '') ? s(o.source_url, 1000) : (/^https?:\/\//i.test(o.url || '') ? s(o.url, 1000) : url),
    fetched_at: s(o.fetched_at, 40), condition: s(o.condition, 30),
  }));
  if (!offers.length) return null;
  return {
    key: s(x.key || `x${Math.abs(hash(url || x.name))}`, 40), kind: 'live', name: s(x.name, 200) || 'External product', brand: s(x.brand, 80),
    image: /^https?:\/\//i.test(x.image || '') ? s(x.image, 1000) : '', description: s(x.description, 600),
    rating: x.rating == null ? offers[0].rating : clamp(Number(x.rating) || 0, 0, 5), review_count: Math.max(0, parseInt(x.review_count, 10) || offers[0].review_count || 0),
    badge: null, specs: [], offers: scoreOffers(offers), url,
  };
}

function hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }

/** Score several comparables against each other and return the verdict */
export function scoreItems(items) {
  const lows = items.map((it) => it.offers[0]?.price_pkr ?? 0).filter(Boolean);
  const min = Math.min(...lows), max = Math.max(...lows);
  for (const it of items) {
    const best = it.offers[0]; it.best = best || null; it.lowest_pkr = best?.price_pkr || 0;
    const price = !best ? 0 : priceScore(best.price_pkr, min);
    const rating = it.rating ? (it.rating / 5) * 100 : 60;
    const reviews = reviewScore(it.review_count);
    const discount = Math.min(100, (best?.discount_pct || 0) * 5);
    const shipping = !best || best.shipping === '—' ? 60 : isFree(best.shipping) ? 100 : 50;
    const total = Math.round((price * WEIGHTS.price + rating * WEIGHTS.rating + reviews * WEIGHTS.reviews + discount * WEIGHTS.discount + shipping * WEIGHTS.shipping) / 100);
    it.score = { score: Math.min(100, total), label: label(total), color: color(total), breakdown: { price: Math.round(price), rating: Math.round(rating), reviews: Math.round(reviews), discount: Math.round(discount), shipping: Math.round(shipping) } };
  }
  const valid = items.filter((i) => i.best);
  const by = (fn, dir = 1) => valid.length ? valid.reduce((a, b) => (fn(b) * dir > fn(a) * dir ? b : a)).key : null;
  const verdict = {
    cheapest: by((i) => i.lowest_pkr, -1), top_rated: by((i) => i.rating || 0), best_value: by((i) => i.score.score),
  };
  const winner = items.find((i) => i.key === verdict.best_value);
  verdict.summary = winner
    ? `${winner.name} has the best overall Smart Score (${winner.score.score}/100).` +
      (verdict.cheapest && verdict.cheapest !== winner.key ? ` ${items.find((i) => i.key === verdict.cheapest).name} is the cheapest option.` : ' It is also competitive on price.')
    : 'Add at least two products to see a verdict.';
  verdict.savings_pkr = lows.length > 1 ? round(max - min) : 0;
  return verdict;
}
