import { loadCatalog, card } from '../catalog.js';
import { comparableFromProduct, sanitizeLive, scoreItems, scoreOffers } from '../score.js';
import { PLATFORM_IDS, status, searchLive, resolveUrl, groupOffers, liveToComparable, priceClose } from '../providers/index.js';
import { identifyImage, visionEnabled } from '../vision.js';
import { similarity, cleanTitle } from '../text.js';
import { sameItem } from '../matching.js';
import { requireUser } from '../auth.js';
import { planOf } from '../plans.js';
import { track } from '../analytics.js';
import { HttpError, rateLimit, str, int } from '../util.js';

const SAVE_LIMIT = { free: 2, basic: 20, premium: Infinity };

const platformsOf = (v) => { const l = String(v || '').split(',').filter((p) => PLATFORM_IDS.includes(p)); return l.length ? l : PLATFORM_IDS; };

async function livePayload(c, query, platforms) {
  const [r, cat] = await Promise.all([searchLive(query, platforms, c.db), import('../catalog.js').then((m) => m.loadCatalog(c.db))]);
  const groups = groupOffers(r.offers).map((g) => { const comp = liveToComparable(g); comp.offers = scoreOffers(comp.offers); return comp; })
    .sort((a, b) => b.offers.length - a.offers.length);
  const catalog = cat.products.map((p) => ({ p, s: similarity(query, `${p.name} ${p.brand}`) })).filter((x) => x.s >= 0.25).sort((a, b) => b.s - a.s).slice(0, 4).map((x) => card(x.p, cat.catMap));
  await c.db.insert('history', { user_id: c.user?.id ?? null, query, results: r.offers.length + catalog.length, kind: 'live' });
  await track(c.db, 'live_search', query, `${r.offers.length} offers`, { groups: groups.length, platforms }, { user_id: c.user?.id ?? null });
  return { query, groups, notes: r.notes, catalog, total_offers: r.offers.length };
}

function hintFromFilename(name) {
  const base = String(name || '').replace(/\.[a-z0-9]+$/i, '').replace(/[-_.+]+/g, ' ').replace(/\b(img|image|images|whatsapp|screenshot|photo|dsc|pxl|copy|final|jpeg|jpg|png|webp)\b/gi, ' ').replace(/\b\d{4,}\b/g, ' ').replace(/\s+/g, ' ').trim();
  return /[a-z]{3,}/i.test(base) ? base.slice(0, 80) : '';
}

export default function reg(route) {
  route('GET', '/live/status', async () => ({ platforms: status(), vision: visionEnabled() }));

  route('GET', '/live/search', async (c) => {
    rateLimit(`live:${c.ip}`, 30, 60_000);
    const q = str(c.query.q, 120);
    if (q.length < 2) throw new HttpError(400, 'Type at least 2 characters to search.');
    return livePayload(c, q, platformsOf(c.query.platforms));
  });

  route('POST', '/live/link', async (c) => {
    rateLimit(`link:${c.ip}`, 20, 60_000);
    const b = await c.body();
    const raw = Array.isArray(b.urls) ? b.urls : String(b.urls || '').split(/[\s,]+/);
    const urls = [...new Set(raw.map((u) => str(u, 1000)).filter(Boolean))].slice(0, 4);
    if (!urls.length) throw new HttpError(400, 'Paste at least one product link.');
    const cat = await loadCatalog(c.db);
    const items = await Promise.all(urls.map(async (url) => {
      try {
        const { offer, platform, notes } = await resolveUrl(url);
        const offers = [offer]; let cross = null;
        if (urls.length === 1 && offer.title) {                       // one link -> also find the same product on the other stores
          const others = PLATFORM_IDS.filter((p) => p !== platform);
          const q = cleanTitle(offer.title);
          if (q) {
            cross = await searchLive(q, others, c.db).catch(() => null);
            const best = new Map();
            for (const o of cross?.offers || []) { const s = similarity(offer.title, o.title); if (sameItem({ title: offer.title, brand: offer.brand, price: offer.price, currency: offer.currency }, o) && priceClose(offer, o) && (!best.has(o.platform) || s > best.get(o.platform).s)) best.set(o.platform, { o, s }); }
            best.forEach(({ o }) => offers.push(o));
          }
        }
        const comparable = liveToComparable({ name: offer.title, brand: offer.brand, image: offer.image, offers });
        comparable.offers = scoreOffers(comparable.offers);
        comparable.url = offer.url;
        const m = cat.products.map((p) => ({ p, s: similarity(offer.title, `${p.name} ${p.brand}`) })).sort((a, b2) => b2.s - a.s)[0];
        await c.db.insert('history', { user_id: c.user?.id ?? null, query: offer.title.slice(0, 120), results: offers.length, kind: 'link' });
        return { ok: true, url, platform, partial: !!offer.partial, notes, comparable, cross_notes: cross?.notes || null, catalog_match: m && m.s >= 0.4 ? card(m.p, cat.catMap) : null };
      } catch (e) { return { ok: false, url, error: e.message || 'Could not read that link.' }; }
    }));
    return { items };
  });

  route('POST', '/live/image', async (c) => {
    rateLimit(`img:${c.ip}`, 10, 60_000);
    const b = await c.body();
    const ident = b.image ? await identifyImage(b.image) : null;       // null when no AI key
    const hint = str(b.hint, 120) || hintFromFilename(b.filename);
    const query = str(ident?.query || ident?.name || hint, 120);
    if (!query) {
      return { enabled: visionEnabled(), identified: null, groups: [], catalog: [], notes: {}, message: visionEnabled()
        ? 'I could not recognise a product in that photo. Try a clearer picture, or type the product name.'
        : 'Photo recognition needs an AI key (ANTHROPIC_API_KEY) on the server. Please type the product name instead.' };
    }
    const payload = await livePayload(c, query, platformsOf(b.platforms));
    return { enabled: visionEnabled(), identified: ident?.name || ident?.query ? ident : { name: query, confidence: null, from: 'hint' }, ...payload };
  });

  route('POST', '/compare/resolve', async (c) => {
    const b = await c.body();
    const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map((x) => int(x, 0)).filter(Boolean))].slice(0, 4);
    const live = (Array.isArray(b.live) ? b.live : []).slice(0, 4).map(sanitizeLive).filter(Boolean);
    const { products, catMap } = await loadCatalog(c.db);
    const items = [
      ...ids.map((id) => products.find((p) => p.id === id)).filter(Boolean).map((p) => comparableFromProduct(p, catMap.get(p.category_id))),
      ...live,
    ].slice(0, 4);
    const verdict = items.length ? scoreItems(items) : null;
    const spec_keys = [...new Set(items.flatMap((i) => (i.specs || []).map((s) => s.k)))];
    return { items, verdict, spec_keys };
  });

  // saved comparisons
  route('GET', '/comparisons', async (c) => {
    requireUser(c);
    const rows = await c.db.list('comparisons', { user_id: c.user.id }, { desc: true });
    const { products } = await loadCatalog(c.db, { all: true });
    return { items: rows.map((r) => ({ id: r.id, name: r.name, created_at: r.created_at, products: r.items.map((i) => (i.kind === 'catalog' ? (() => { const p = products.find((x) => x.id === i.id); return { kind: 'catalog', id: i.id, name: p?.name || 'Removed product', image: p?.image || '' }; })() : { kind: 'live', name: i.name, image: i.image })) })), limit: SAVE_LIMIT[c.user.plan] === Infinity ? null : SAVE_LIMIT[c.user.plan] ?? 2 };
  });

  route('GET', '/comparisons/:id', async (c) => {
    requireUser(c);
    const r = await c.db.get('comparisons', c.params.id);
    if (!r || r.user_id !== c.user.id) throw new HttpError(404, 'Comparison not found.');
    return { id: r.id, name: r.name, ids: r.items.filter((i) => i.kind === 'catalog').map((i) => i.id), live: r.items.filter((i) => i.kind === 'live') };
  });

  route('POST', '/comparisons', async (c) => {
    requireUser(c);
    const b = await c.body();
    const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map((x) => int(x, 0)).filter(Boolean))].slice(0, 4);
    const live = (Array.isArray(b.live) ? b.live : []).slice(0, 4).map(sanitizeLive).filter(Boolean);
    if (ids.length + live.length < 2) throw new HttpError(400, 'Add at least two products before saving.');
    const limit = SAVE_LIMIT[c.user.plan] ?? 2;
    const mine = await c.db.list('comparisons', { user_id: c.user.id });
    if (mine.length >= limit) throw new HttpError(403, `Your ${planOf(c.user.plan).name} plan allows ${limit} saved comparisons. Delete one or upgrade.`);
    const row = await c.db.insert('comparisons', { user_id: c.user.id, name: str(b.name, 100) || 'My comparison', items: [...ids.map((id) => ({ kind: 'catalog', id })), ...live] });
    await track(c.db, 'comparison', row.name, `${ids.length + live.length} products`, { ids, live: live.map((l) => l.name) }, { user_id: c.user.id });
    return { id: row.id };
  });

  route('DELETE', '/comparisons/:id', async (c) => {
    requireUser(c);
    const r = await c.db.get('comparisons', c.params.id);
    if (!r || r.user_id !== c.user.id) throw new HttpError(404, 'Comparison not found.');
    await c.db.remove('comparisons', r.id);
    return { ok: true };
  });
}
