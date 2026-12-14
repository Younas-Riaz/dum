// Catalogue queries (search, cards, filters)
import { normalize, keyWords, fuzzyEq } from './text.js';
import { normOffer } from './score.js';
import { clamp } from './util.js';

export async function loadCatalog(db, { all = false } = {}) {
  const [products, cats] = await Promise.all([db.list('products'), db.list('categories')]);
  const catMap = new Map(cats.map((c) => [c.id, c]));
  return { products: all ? products : products.filter((p) => p.is_active), cats, catMap };
}

export function card(p, catMap) {
  const offers = (p.sources || []).map(normOffer).sort((a, b) => a.price_pkr - b.price_pkr);
  const best = offers[0];
  const c = catMap?.get(p.category_id);
  const orig = offers.reduce((m, o) => Math.max(m, o.original_price ? (o.original_price * o.price_pkr) / (o.price || 1) : 0), 0);
  return {
    id: p.id, name: p.name, brand: p.brand || '', image: p.image, rating: p.rating, review_count: p.review_count, badge: p.badge, badge_color: p.badge_color,
    category_id: p.category_id, category_name: c?.name || '', category_slug: c?.slug || '', is_active: p.is_active, views: p.views || 0,
    lowest_price: best?.price || 0, lowest_pkr: best?.price_pkr || 0, currency: best?.currency || 'PKR', best_store: best?.platform || '',
    highest_orig_pkr: Math.round(orig), discount_pct: best?.discount_pct || 0, store_count: offers.length, created_at: p.created_at,
  };
}

function haystacks(p, c) {
  const name = normalize(p.name), brand = normalize(p.brand), cat = normalize(`${c?.name || ''} ${c?.slug || ''}`);
  const rest = normalize(`${p.description || ''} ${(p.specs || []).map((s) => `${s.k} ${s.v}`).join(' ')}`);
  return { name, brand, cat, rest, nameTokens: name.split(' ') };
}

function rank(p, c, tokens) {
  const h = haystacks(p, c); let total = 0, matched = 0;
  for (const t of tokens) {
    let w = 0;
    if (h.name.includes(t) || h.nameTokens.some((x) => fuzzyEq(x, t))) w = 3;
    else if (h.brand.includes(t) || fuzzyEq(h.brand, t)) w = 2;
    else if (h.cat.includes(t)) w = 1.5;
    else if (h.rest.includes(t)) w = 1;
    if (w) matched++;
    total += w;
  }
  return { total, matched };
}

export const SORTS = ['relevance', 'popular', 'rating', 'price_asc', 'price_desc', 'discount', 'newest', 'name'];

export function searchProducts(products, catMap, o = {}) {
  const per = clamp(parseInt(o.per, 10) || 12, 1, 48);
  const tokens = keyWords(o.q || '');
  let rows = products.map((p) => ({ p, c: catMap.get(p.category_id) }));
  if (o.category) rows = rows.filter((r) => r.c?.slug === o.category);
  if (o.brand) rows = rows.filter((r) => normalize(r.p.brand) === normalize(o.brand));

  let cards = rows.map(({ p, c }) => ({ ...card(p, catMap), _r: tokens.length ? rank(p, c, tokens) : { total: 0, matched: 0 } }));
  if (tokens.length) {
    const need = tokens.length;
    let hit = cards.filter((x) => x._r.matched === need);
    if (!hit.length && need > 1) hit = cards.filter((x) => x._r.matched >= Math.ceil(need / 2));
    cards = hit;
  }
  const min = Number(o.min) || 0, max = Number(o.max) || 0;
  if (min) cards = cards.filter((x) => x.lowest_pkr >= min);
  if (max) cards = cards.filter((x) => x.lowest_pkr <= max);

  const sort = SORTS.includes(o.sort) ? o.sort : tokens.length ? 'relevance' : 'popular';
  const by = {
    relevance: (a, b) => b._r.total - a._r.total || b.review_count - a.review_count,
    popular: (a, b) => (b.views + b.review_count / 50) - (a.views + a.review_count / 50),
    rating: (a, b) => b.rating - a.rating || b.review_count - a.review_count,
    price_asc: (a, b) => a.lowest_pkr - b.lowest_pkr, price_desc: (a, b) => b.lowest_pkr - a.lowest_pkr,
    discount: (a, b) => b.discount_pct - a.discount_pct, newest: (a, b) => String(b.created_at).localeCompare(String(a.created_at)),
    name: (a, b) => a.name.localeCompare(b.name),
  }[sort];
  cards.sort(by);

  const total = cards.length, pages = Math.max(1, Math.ceil(total / per)), page = clamp(parseInt(o.page, 10) || 1, 1, pages);
  const items = cards.slice((page - 1) * per, page * per).map(({ _r, ...x }) => x);
  return { items, total, page, pages, per, sort };
}
