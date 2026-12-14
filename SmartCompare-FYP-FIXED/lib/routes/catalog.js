import { loadCatalog, card, searchProducts } from '../catalog.js';
import { comparableFromProduct } from '../score.js';
import { status } from '../providers/index.js';
import { llmEnabled } from '../llm.js';
import { visionEnabled } from '../vision.js';
import { RATES, toPKR } from '../fx.js';
import { PLANS } from '../plans.js';
import { categorySlugOf } from '../matching.js';
import { track } from '../analytics.js';
import { normalize } from '../text.js';
import { HttpError, int } from '../util.js';

export default function reg(route) {
  route('GET', '/meta', async (c) => {
    const { cats, products, catMap } = await loadCatalog(c.db);
    const counts = {}; products.forEach((p) => { counts[p.category_id] = (counts[p.category_id] || 0) + 1; });
    const scraped = await c.db.list('scraped', null, { desc: true, limit: 400 }).catch(() => []);
    const recentSince = Date.now() - 7 * 86400000;
    const live = new Map();
    for (const s of scraped) {
      const slug = s.category || categorySlugOf(s.name);
      if (!slug) continue;
      const x = live.get(slug) || { count: 0, brands: new Map(), price: 0, priced: 0, recent: 0 };
      x.count++; if (s.brand) x.brands.set(s.brand, (x.brands.get(s.brand) || 0) + 1);
      if (Number(s.price) > 0) { x.price += toPKR(Number(s.price), s.currency); x.priced++; }
      if (new Date(s.fetched_at || s.updated_at).getTime() >= recentSince) x.recent++;
      live.set(slug, x);
    }
    return {
      categories: cats.filter((x) => x.is_active).sort((a, b) => a.sort_order - b.sort_order).map((x) => {
        const l = live.get(x.slug);
        return {
          ...x, count: counts[x.id] || 0,
          scraped_count: l?.count || 0, trending: l?.recent || 0,
          avg_price_pkr: l?.priced ? Math.round(l.price / l.priced) : null,
          brands: l ? [...l.brands].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name]) => name) : [],
        };
      }),
      platforms: status(), plans: PLANS.map((p) => ({ ...p, tracking: p.tracking === Infinity ? null : p.tracking })),
      features: { llm: llmEnabled(), vision: visionEnabled(), db: c.db.mode, persistent: c.db.persistent }, rates: { USD: RATES.USD },
      stats: { products: products.length, stores: new Set(products.flatMap((p) => (p.sources || []).map((s) => s.platform))).size, scraped: scraped.length },
    };
  });

  route('GET', '/home', async (c) => {
    const { products, catMap } = await loadCatalog(c.db);
    const cards = products.map((p) => card(p, catMap));
    return {
      trending: [...cards].sort((a, b) => (b.views + b.review_count / 50) - (a.views + a.review_count / 50)).slice(0, 8),
      deals: [...cards].sort((a, b) => b.discount_pct - a.discount_pct).slice(0, 4),
    };
  });

  route('GET', '/products', async (c) => {
    const { products: catProducts, cats, catMap } = await loadCatalog(c.db);
    // Load real scraped products from public store pages (never sample catalogue data)
    let scrapedProducts = [];
    try { scrapedProducts = (await c.db.list('scraped_products', null, { desc: true, limit: 200 })).map((r) => ({
      id: r.id, name: r.name, brand: r.brand || '', category_id: 0,
      image: r.image, description: '', rating: r.rating ?? 0, review_count: r.review_count || 0,
      badge: null, badge_color: '#0a9168', is_active: true, views: 0,
      sources: r.sources || [], specs: r.specs || [], is_scraped: true,
    })); } catch { /* ignore */ }
    const allProducts = [...catProducts, ...scrapedProducts];
    const q = String(c.query.q || '').trim().slice(0, 100);
    const res = searchProducts(allProducts, catMap, { ...c.query, q });
    if (q && res.page === 1) await c.db.insert('history', { user_id: c.user?.id ?? null, query: q, results: res.total, kind: 'search' });
    // Priority: scraped products over catalogue; show "no real products" message when empty
    const hasScraped = scrapedProducts.length > 0;
    const hasMatchingCatalogue = catProducts.some((p) => normalize(p.name).includes(q.toLowerCase()) || normalize(p.brand).includes(q.toLowerCase()));
    const brands = [...new Set(allProducts.map((p) => p.brand).filter(Boolean))].sort();
    return {
      ...res, q, brands,
      is_scraped: hasScraped,
      show_no_results: !hasScraped && !hasMatchingCatalogue && !!q,
      products: hasScraped ? scrapedProducts : (hasMatchingCatalogue ? catProducts : allProducts),
    };
  });

  route('GET', '/suggest', async (c) => {
    const { products, catMap } = await loadCatalog(c.db);
    const q = String(c.query.q || '').trim().slice(0, 60);
    if (q.length < 2) return { items: [] };
    return { items: searchProducts(products, catMap, { q, per: 6 }).items.map((p) => ({ id: p.id, name: p.name, image: p.image, lowest_pkr: p.lowest_pkr })) };
  });

  route('GET', '/products/:id', async (c) => {
    const id = int(c.params.id, 0);
    const p = await c.db.get('products', id);
    if (!p || (!p.is_active && c.user?.role !== 'admin')) throw new HttpError(404, 'Product not found.');
    await c.db.increment('products', id, 'views');
    const { products, catMap } = await loadCatalog(c.db);
    const comp = comparableFromProduct(p, catMap.get(p.category_id));
    await track(c.db, 'product_view', p.name, comp.category || '', { product_id: id, category_id: p.category_id }, { user_id: c.user?.id ?? null });
    const related = products.filter((x) => x.id !== id && x.category_id === p.category_id).slice(0, 4).map((x) => card(x, catMap));
    // price history for the chart = cheapest price per date across all stores
    const byDate = new Map();
    for (const o of comp.offers) for (const h of o.history || []) byDate.set(h.d, Math.min(byDate.get(h.d) ?? Infinity, h.p * (o.price_pkr / (o.price || 1))));
    const history = [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([d, p2]) => ({ d, p: Math.round(p2) }));
    let is_favorite = false, tracking = null;
    if (c.user) {
      is_favorite = (await c.db.list('favorites', { user_id: c.user.id, product_id: id })).length > 0;
      tracking = (await c.db.list('tracking', { user_id: c.user.id, product_id: id }))[0] || null;
    }
    return { product: { ...comp, views: (p.views || 0) + 1, is_active: p.is_active }, history, related, is_favorite, tracking };
  });
}
