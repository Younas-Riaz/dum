import { loadCatalog, card } from '../catalog.js';
import { requireAdmin, publicUser, verifyPassword } from '../auth.js';
import { DEFAULT_ADMIN } from '../seed.js';
import { STORE_LINKS, loadDemoProducts } from '../demo-data.js';
import { brandOf, categorySlugOf } from '../matching.js';
import { toPKR } from '../fx.js';
import { HttpError, str, int, num, slugify, now } from '../util.js';

const day = (d) => new Date(d).toISOString().slice(0, 10);
const lastDays = (n) => Array.from({ length: n }, (_, i) => day(Date.now() - (n - 1 - i) * 86400000));
const normKey = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const timeOf = (v) => { const t = new Date(v).getTime(); return Number.isFinite(t) ? t : 0; };
const datasetAnswer = (source) => ['nlp', 'knowledge', 'albert'].includes(String(source || '').toLowerCase());
const isTrained = (q) => datasetAnswer(q.source) && !['unknown', 'empty'].includes(String(q.intent || '').toLowerCase());

const LOG_TYPES = ['search', 'scraping', 'comparison', 'chatbot', 'admin', 'error'];
function dateRange(q = {}) {
  const from = /^\d{4}-\d{2}-\d{2}$/.test(String(q.from || '')) ? String(q.from) : '';
  const to = /^\d{4}-\d{2}-\d{2}$/.test(String(q.to || '')) ? String(q.to) : '';
  return { from: from ? timeOf(`${from}T00:00:00.000Z`) : 0, to: to ? timeOf(`${to}T23:59:59.999Z`) : Infinity, fromDay: from, toDay: to };
}
const inRange = (at, r) => { const t = timeOf(at); return t >= r.from && t <= r.to; };
const tokensOf = (s) => new Set(normKey(s).split(' ').filter((w) => w.length > 2 && !/^\d+$/.test(w)));
function overlaps(a, b, min = 3) {
  const A = tokensOf(a), B = tokensOf(b);
  if (!A.size || !B.size) return false;
  let hit = 0; for (const t of A) if (B.has(t)) hit++;
  return hit >= Math.min(min, A.size, B.size);
}
const weekOf = (d) => { const x = new Date(`${d}T00:00:00.000Z`); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
const stamp = (v) => (v ? String(v).slice(0, 10) : '');

function comboRows({ comparisons, cat, scraped, offers, range = { from: 0, to: Infinity } }) {
  const productById = new Map((cat.products || []).map((p) => [p.id, p]));
  const catById = new Map([...(cat.cats || []).map((x) => [x.id, x])]);
  const map = new Map();
  for (const cp of comparisons || []) {
    if (!inRange(cp.created_at, range)) continue;
    const items = (Array.isArray(cp.items) ? cp.items : []).slice(0, 4).map((i) => {
      const p = i.kind === 'catalog' ? productById.get(i.id) : null;
      return { kind: i.kind || 'live', id: i.id, name: p?.name || String(i.name || 'Removed product'), image: p?.image || i.image || '' };
    }).filter((i) => i.name && i.name !== 'Removed product');
    if (items.length < 2) continue;
    const key = items.slice(0, 3).map((i) => normKey(i.name)).join('|');
    const x = map.get(key) || { key, name: items.slice(0, 3).map((i) => i.name).join(' vs '), items, n: 0, last_at: cp.created_at, categories: new Set(), stores: new Map(), users: new Set() };
    x.n++;
    if (timeOf(cp.created_at) >= timeOf(x.last_at)) x.last_at = cp.created_at;
    if (cp.user_id) x.users.add(cp.user_id);
    for (const it of items) {
      const p = it.kind === 'catalog' ? productById.get(it.id) : null;
      if (p) { const c = catById.get(p.category_id); if (c) x.categories.add(c.name); for (const s of p.sources || []) x.stores.set(s.platform, (x.stores.get(s.platform) || 0) + 1); }
    }
    map.set(key, x);
  }
  const rows = [...map.values()];
  for (const x of rows) {
    for (const it of x.items) {
      for (const o of offers || []) {
        if (!overlaps(it.name, o.title)) continue;
        x.stores.set(o.platform, (x.stores.get(o.platform) || 0) + 1);
      }
      for (const s of scraped || []) {
        if (!overlaps(it.name, s.name)) continue;
        x.stores.set(s.source, (x.stores.get(s.source) || 0) + 1);
      }
    }
  }
  return rows.map((x) => ({
    key: x.key, name: x.name, items: x.items.map((i) => i.name), n: x.n, last_at: x.last_at,
    category: x.categories.size === 1 ? [...x.categories][0] : x.categories.size > 1 ? 'Mixed' : 'Live results',
    top_stores: [...x.stores].map(([platform, n]) => ({ platform, n })).sort((a, b) => b.n - a.n).slice(0, 3),
    users: x.users.size,
  })).sort((a, b) => b.n - a.n || timeOf(b.last_at) - timeOf(a.last_at));
}

async function log(c, action, details = '') { await c.db.insert('logs', { admin_id: c.user.id, admin_name: c.user.name, action, details: String(details).slice(0, 300), ip: c.ip }); }

function parseSpecs(v) {
  if (Array.isArray(v)) return v.map((s) => ({ k: str(s.k, 60), v: str(s.v, 200) })).filter((s) => s.k && s.v).slice(0, 30);
  return String(v || '').split('\n').map((l) => { const i = l.indexOf(':'); return i > 0 ? { k: str(l.slice(0, i), 60), v: str(l.slice(i + 1), 200) } : null; }).filter((s) => s && s.k && s.v).slice(0, 30);
}

function buildSources(list, prev = []) {
  const today = day(Date.now());
  return (Array.isArray(list) ? list : []).slice(0, 10).map((s) => {
    const platform = str(s.platform, 40), price = num(s.price, 0);
    if (!platform || price <= 0) return null;
    const old = prev.find((x) => x.platform === platform);
    const history = [...(old?.history || [])];
    if (!old || old.price !== price) history.push({ d: today, p: price });
    const original = num(s.original_price, 0);
    return {
      platform, icon: old?.icon || str(s.icon, 8) || '🏪', price, original_price: original > price ? original : 0, currency: str(s.currency, 5).toUpperCase() || 'PKR',
      availability: ['in_stock', 'limited', 'out_of_stock'].includes(s.availability) ? s.availability : 'in_stock', shipping: str(s.shipping, 40) || 'Free', delivery_days: str(s.delivery_days, 30) || '3-5 days',
      seller: str(s.seller, 80) || platform, rating: Math.min(5, Math.max(0, num(s.rating, 4))), history, updated_at: now(),
      url: /^https?:\/\//.test(s.url || '') ? str(s.url, 500) : (STORE_LINKS[platform] || ((q) => `https://www.google.com/search?q=${q}`))(encodeURIComponent(str(s.name || '', 100))),
    };
  }).filter(Boolean);
}

async function productFromBody(c, b, prev) {
  const name = str(b.name, 200);
  if (name.length < 2) throw new HttpError(400, 'Product name is required.');
  const cat = await c.db.get('categories', int(b.category_id, 0));
  if (!cat) throw new HttpError(400, 'Choose a category.');
  const sources = buildSources((b.sources || []).map((s) => ({ ...s, name })), prev?.sources);
  if (!sources.length) throw new HttpError(400, 'Add at least one store with a price.');
  return {
    name, brand: str(b.brand, 80), category_id: cat.id, image: /^https?:\/\//.test(b.image || '') ? str(b.image, 500) : (prev?.image || ''),
    description: str(b.description, 1500), rating: Math.min(5, Math.max(0, num(b.rating, 4.5))), review_count: Math.max(0, int(b.review_count, 0)),
    badge: str(b.badge, 40) || null, badge_color: /^#[0-9a-f]{6}$/i.test(b.badge_color || '') ? b.badge_color : '#0a9168', specs: parseSpecs(b.specs), sources,
  };
}

export default function reg(route) {
  route('GET', '/admin/stats', async (c) => {
    requireAdmin(c);
    const [users, products, contacts, payments, history, chats, allLogs, cat] = await Promise.all([
      c.db.list('users'), c.db.list('products'), c.db.list('contacts'), c.db.list('payments'), c.db.list('history'), c.db.list('chat'), c.db.list('logs', null, { desc: true, limit: 400 }), loadCatalog(c.db, { all: true }),
    ]);
    const days = lastDays(7);
    const series = (rows) => { const m = Object.fromEntries(days.map((d) => [d, 0])); rows.forEach((r) => { const d = day(r.created_at); if (d in m) m[d]++; }); return days.map((d) => ({ d, n: m[d] })); };
    const questions = chats.filter((m) => m.role === 'user');
    const queryMap = new Map();
    for (const h of history) { const k = normKey(h.query); if (!k) continue; const x = queryMap.get(k) || { query: h.query, n: 0, results: 0 }; x.n++; x.results += Number(h.results) || 0; queryMap.set(k, x); }
    const topSearch = [...queryMap.values()].sort((a, b) => b.n - a.n).slice(0, 5);
    return {
      counts: { users: users.length, products: products.filter((p) => p.is_active).length, unread: contacts.filter((m) => m.status === 'unread').length, revenue: payments.filter((p) => p.status === 'completed').reduce((s, p) => s + p.amount, 0), searches: history.length, chats: questions.length },
      signups: series(users), searches: series(history),
      top_products: [...cat.products].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 5).map((p) => ({ id: p.id, name: p.name, views: p.views || 0 })),
      recent_users: [...users].slice(-5).reverse().map(publicUser), unread_messages: contacts.filter((m) => m.status === 'unread').slice(-5).reverse(), logs: allLogs.slice(0, 8),
      insights: {
        scrape_searches: history.filter((h) => ['live', 'link'].includes(h.kind)).length,
        zero_searches: history.filter((h) => !h.results).length,
        logs_today: allLogs.filter((l) => day(l.created_at) === day(Date.now())).length,
        dataset_answers: questions.filter(isTrained).length,
        training_alerts: questions.filter((q) => !isTrained(q)).length,
        categories: cat.cats.length,
        top_searches: topSearch,
      },
      default_password: await verifyPassword(DEFAULT_ADMIN.password, c.user.password),
      plans: { free: users.filter((u) => u.plan === 'free').length, basic: users.filter((u) => u.plan === 'basic').length, premium: users.filter((u) => u.plan === 'premium').length },
    };
  });

  // ── logs: unified audit trail (searches, scraping, comparisons, chatbot, admin, errors)
  route('GET', '/admin/logs', async (c) => {
    requireAdmin(c);
    const per = 25;
    const q = normKey(c.query.q);
    const type = LOG_TYPES.includes(String(c.query.type)) ? String(c.query.type) : 'all';
    const status = String(c.query.status || '').slice(0, 20);
    const range = dateRange(c.query);
    const [logs, history, scrapeLogs, chats, comparisons, sourceStatus, users] = await Promise.all([
      c.db.list('logs', null, { desc: true, limit: 2000 }), c.db.list('history', null, { desc: true, limit: 2000 }),
      c.db.list('scrapeLogs', null, { desc: true, limit: 2000 }), c.db.list('chat', null, { desc: true, limit: 2000 }),
      c.db.list('comparisons', null, { desc: true, limit: 1000 }), c.db.list('sourceStatus', null, { desc: true, limit: 100 }),
      c.db.list('users'),
    ]);
    const who = new Map(users.map((u) => [u.id, u.name]));
    const events = [];
    const push = (e) => { if (e.at && inRange(e.at, range)) events.push(e); };
    for (const l of logs) push({ id: `a${l.id}`, type: 'admin', at: l.created_at, title: l.action, detail: l.details || 'Admin action', user: l.admin_name || 'Admin', ip: l.ip || '', status: 'ok', source: 'admin', level: 'info' });
    for (const h of history) push({ id: `s${h.id}`, type: 'search', at: h.created_at, title: h.query, detail: `${Number(h.results) || 0} result${Number(h.results) === 1 ? '' : 's'} · ${h.kind || 'search'}`, user: who.get(h.user_id) || 'Guest', ip: '', status: Number(h.results) > 0 ? 'ok' : 'empty', source: h.kind || 'search', level: Number(h.results) > 0 ? 'info' : 'warn' });
    for (const l of scrapeLogs) push({ id: `l${l.id}`, type: 'scraping', at: l.fetched_at, title: `${l.source}: ${l.query || l.url || 'scrape'}`, detail: `${Number(l.items) || 0} offer${Number(l.items) === 1 ? '' : 's'} · ${Number(l.duration_ms) || 0} ms${l.error ? ` · ${l.error}` : ''}`, user: 'Scraper', ip: '', status: l.status || 'ok', source: l.source, url: l.url || '', level: l.status === 'failed' ? 'error' : l.status === 'empty' ? 'warn' : 'info' });
    for (const s of sourceStatus) if (s.last_error) push({ id: `e${s.id}`, type: 'error', at: s.last_check || s.last_success, title: `Source error: ${s.source}`, detail: s.last_error, user: 'Scraper health', ip: '', status: 'failed', source: s.source, level: 'error' });
    for (const m of chats.filter((x) => x.role === 'user')) push({ id: `c${m.id}`, type: 'chatbot', at: m.created_at, title: m.message, detail: `${m.intent || 'chat'} · ${m.source || 'unknown'}`, user: who.get(m.user_id) || 'Guest', ip: '', status: 'ok', source: m.source || 'unknown', level: 'info' });
    for (const cp of comparisons) push({ id: `p${cp.id}`, type: 'comparison', at: cp.created_at, title: cp.name, detail: `${Array.isArray(cp.items) ? cp.items.length : 0} products compared`, user: who.get(cp.user_id) || 'Deleted user', ip: '', status: 'ok', source: 'comparison', level: 'info' });
    events.sort((a, b) => timeOf(b.at) - timeOf(a.at));
    const matchType = (e) => type === 'all' || (type === 'error' ? (e.type === 'error' || e.level === 'error') : e.type === type);
    const filtered = events.filter((e) => matchType(e) && (!status || e.status === status) && (!q || `${e.title} ${e.detail} ${e.user} ${e.source} ${e.ip} ${e.url || ''}`.toLowerCase().includes(q)));
    const pages = Math.max(1, Math.ceil(filtered.length / per));
    const page = Math.min(pages, Math.max(1, int(c.query.page, 1)));
    const counts = { all: events.length };
    for (const e of events) counts[e.type] = (counts[e.type] || 0) + 1;
    counts.error = events.filter((e) => e.type === 'error' || e.level === 'error').length;
    const actions = [...new Set(logs.map((l) => l.action))].sort();
    return {
      items: filtered.slice((page - 1) * per, page * per), total: filtered.length, page, pages,
      actions, types: LOG_TYPES.map((id) => ({ id, n: counts[id] || 0 })),
      range: { from: range.fromDay, to: range.toDay },
      stats: {
        total: events.length, today: events.filter((e) => day(e.at) === day(Date.now())).length,
        admins: new Set(logs.map((l) => l.admin_name)).size, latest: events[0]?.at || null,
        searches: history.length, scrapes: scrapeLogs.length, chats: chats.filter((m) => m.role === 'user').length,
        comparisons: comparisons.length, admin_actions: logs.length, errors: counts.error,
        success_rate: scrapeLogs.length ? pct(scrapeLogs.filter((l) => l.status === 'ok').length, scrapeLogs.length) : 0,
      },
    };
  });
  route('DELETE', '/admin/logs', async (c) => {
    requireAdmin(c);
    const scope = ['admin', 'scrape', 'all'].includes(String(c.query.scope)) ? String(c.query.scope) : 'admin';
    if (scope !== 'scrape') await c.db.removeWhere('logs', {});
    if (scope !== 'admin') await c.db.removeWhere('scrapeLogs', {});
    await log(c, 'clear logs', `Scope: ${scope}`);
    return { ok: true, scope };
  });

  // ── activity history: one timeline across searches, viewed products, stores, chats, saves and admin actions
  route('GET', '/admin/activity', async (c) => {
    requireAdmin(c);
    const range = dateRange(c.query);
    const [users, history, chats, favorites, comparisons, tracking, logs, scrapeLogs, analytics, cat] = await Promise.all([
      c.db.list('users'), c.db.list('history', null, { desc: true, limit: 600 }), c.db.list('chat', null, { desc: true, limit: 600 }),
      c.db.list('favorites', null, { desc: true, limit: 300 }), c.db.list('comparisons', null, { desc: true, limit: 300 }),
      c.db.list('tracking', null, { desc: true, limit: 300 }), c.db.list('logs', null, { desc: true, limit: 300 }),
      c.db.list('scrapeLogs', null, { desc: true, limit: 400 }), c.db.list('analytics', null, { desc: true, limit: 800 }), loadCatalog(c.db, { all: true }),
    ]);
    const who = new Map(users.map((u) => [u.id, u.name]));
    const product = new Map(cat.products.map((p) => [p.id, p.name]));
    const events = [];
    const push = (type, at, title, meta, extra = {}) => { if (!at) return; events.push({ type, at, title, meta, ...extra }); };
    for (const u of users) push('account', u.created_at, `${u.name} created an account`, u.email, { user: u.name });
    for (const h of history) push(h.kind === 'live' ? 'scrape' : h.kind === 'link' ? 'link' : 'search', h.created_at, h.query, `${h.results || 0} result${h.results === 1 ? '' : 's'} · ${h.kind}`, { user: who.get(h.user_id) || 'Guest' });
    for (const m of chats.filter((x) => x.role === 'user')) push('chat', m.created_at, m.message, `${m.intent || 'chat'} · ${m.source || 'unknown'}`, { user: who.get(m.user_id) || 'Guest' });
    for (const f of favorites) push('favorite', f.created_at, product.get(f.product_id) || 'Removed product', 'Saved to favourites', { user: who.get(f.user_id) || 'Deleted user' });
    for (const cp of comparisons) push('comparison', cp.created_at, cp.name, `${Array.isArray(cp.items) ? cp.items.length : 0} products compared`, { user: who.get(cp.user_id) || 'Deleted user' });
    for (const t of tracking) push('alert', t.created_at, `Price alert: ${product.get(t.product_id) || 'Removed product'}`, `Target PKR ${Number(t.target_price).toLocaleString('en-US')}`, { user: who.get(t.user_id) || 'Deleted user' });
    for (const l of logs) push('admin', l.created_at, l.action, l.details || 'Admin action', { user: l.admin_name || 'Admin' });
    for (const e of analytics.filter((x) => x.type === 'product_view')) push('view', e.created_at, e.key || 'Viewed a product', e.label || 'Product page view', { user: who.get(e.user_id) || 'Guest' });
    for (const l of scrapeLogs) push(l.status === 'failed' ? 'error' : 'store', l.fetched_at, `${l.source}${l.query ? `: ${l.query}` : ''}`, `${l.status || 'ok'} · ${l.items || 0} offers${l.error ? ` · ${l.error}` : ''}`, { user: 'Scraper' });
    events.sort((a, b) => timeOf(b.at) - timeOf(a.at));
    const inWindow = events.filter((e) => inRange(e.at, range));
    const type = String(c.query.type || 'all');
    const q = normKey(c.query.q);
    const filtered = inWindow.filter((e) => (type === 'all' || e.type === type) && (!q || `${e.title} ${e.meta} ${e.user}`.toLowerCase().includes(q)));
    const per = 30;
    const pages = Math.max(1, Math.ceil(filtered.length / per));
    const page = Math.min(pages, Math.max(1, int(c.query.page, 1)));
    const counts = { all: inWindow.length };
    for (const e of inWindow) counts[e.type] = (counts[e.type] || 0) + 1;
    return { items: filtered.slice((page - 1) * per, page * per), total: filtered.length, page, pages, counts, range: { from: range.fromDay, to: range.toDay } };
  });

  // ── trends: charts, top categories/brands/stores and period-over-period deltas
  route('GET', '/admin/trends', async (c) => {
    requireAdmin(c);
    const days = [7, 14, 30, 90].includes(int(c.query.days, 14)) ? int(c.query.days, 14) : 14;
    const [users, history, chats, comparisons, scraped, offers, scrapeLogs, sourceStatus, cat] = await Promise.all([
      c.db.list('users'), c.db.list('history'), c.db.list('chat'), c.db.list('comparisons'),
      c.db.list('scraped', null, { desc: true, limit: 1000 }), c.db.list('offers', null, { desc: true, limit: 2000 }),
      c.db.list('scrapeLogs', null, { desc: true, limit: 1000 }), c.db.list('sourceStatus'), loadCatalog(c.db, { all: true }),
    ]);
    const labels = lastDays(days), start = timeOf(`${labels[0]}T00:00:00.000Z`), prevStart = start - days * 86400000;
    const empty = () => Object.fromEntries(labels.map((d) => [d, 0]));
    const rows = { searches: empty(), scrape: empty(), chats: empty(), signups: empty(), comparisons: empty() };
    const totals = { searches: 0, scrape: 0, live: 0, links: 0, catalogue: 0, zero: 0, results: 0, chats: 0, dataset: 0, signups: 0, comparisons: 0 };
    const prev = { searches: 0, chats: 0, signups: 0, comparisons: 0 };
    const queries = new Map(), intents = new Map(), prevQueries = new Map();
    for (const h of history) {
      const t = timeOf(h.created_at), d = day(h.created_at), k = h.kind || 'search', key = normKey(h.query);
      if (t >= prevStart && t < start) { prev.searches++; if (key) prevQueries.set(key, (prevQueries.get(key) || 0) + 1); }
      if (t < start) continue;
      totals.searches++; totals.results += Number(h.results) || 0;
      if (!h.results) totals.zero++;
      if (k === 'live') { totals.live++; totals.scrape++; } else if (k === 'link') { totals.links++; totals.scrape++; } else totals.catalogue++;
      if (d in rows.searches) { rows.searches[d]++; if (k !== 'search') rows.scrape[d]++; }
      if (key) { const x = queries.get(key) || { key, query: h.query, n: 0, results: 0, live: 0 }; x.n++; x.results += Number(h.results) || 0; if (k !== 'search') x.live++; queries.set(key, x); }
    }
    for (const m of chats) {
      const t = timeOf(m.created_at), d = day(m.created_at);
      if (m.role !== 'user') continue;
      if (t >= prevStart && t < start) prev.chats++;
      if (t < start) continue;
      totals.chats++; if (isTrained(m)) totals.dataset++;
      if (d in rows.chats) rows.chats[d]++;
      const k = m.intent || 'chat'; intents.set(k, (intents.get(k) || 0) + 1);
    }
    for (const u of users) {
      const t = timeOf(u.created_at), d = day(u.created_at);
      if (t >= prevStart && t < start) prev.signups++;
      if (t < start) continue;
      totals.signups++; if (d in rows.signups) rows.signups[d]++;
    }
    for (const cp of comparisons) {
      const t = timeOf(cp.created_at), d = day(cp.created_at);
      if (t >= prevStart && t < start) prev.comparisons++;
      if (t < start) continue;
      totals.comparisons++; if (d in rows.comparisons) rows.comparisons[d]++;
    }
    const series = labels.map((d) => ({ d, searches: rows.searches[d], scrape: rows.scrape[d], chats: rows.chats[d], signups: rows.signups[d], comparisons: rows.comparisons[d] }));
    const weekMap = new Map();
    for (const row of series) {
      const w = weekOf(row.d);
      const x = weekMap.get(w) || { w, searches: 0, scrape: 0, chats: 0, signups: 0, comparisons: 0 };
      x.searches += row.searches; x.scrape += row.scrape; x.chats += row.chats; x.signups += row.signups; x.comparisons += row.comparisons;
      weekMap.set(w, x);
    }
    const weekly = [...weekMap.values()].sort((a, b) => a.w.localeCompare(b.w));
    const products = cat.products;
    const scrapedBy = new Map();
    for (const s of scraped) {
      const slug = s.category || categorySlugOf(s.name);
      if (!slug) continue;
      const x = scrapedBy.get(slug) || { count: 0, brands: new Map(), price: 0, priced: 0, recent: 0 };
      x.count++; const b = s.brand || brandOf(s); if (b) x.brands.set(b, (x.brands.get(b) || 0) + 1);
      if (Number(s.price) > 0) { x.price += toPKR(Number(s.price), s.currency); x.priced++; }
      if (timeOf(s.fetched_at || s.updated_at) >= start) x.recent++;
      scrapedBy.set(slug, x);
    }
    const categories = cat.cats.map((x) => {
      const mine = products.filter((p) => p.category_id === x.id);
      const live = scrapedBy.get(x.slug);
      return {
        id: x.id, name: x.name, icon: x.icon, is_active: x.is_active, products: mine.length, active: mine.filter((p) => p.is_active).length,
        views: mine.reduce((s, p) => s + (p.views || 0), 0), offers: mine.reduce((s, p) => s + (p.sources || []).length, 0),
        scraped: live?.count || 0, trending: live?.recent || 0, avg_price_pkr: live?.priced ? Math.round(live.price / live.priced) : null,
        brands: live ? [...live.brands].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n) : [],
      };
    }).sort((a, b) => (b.products + b.scraped) - (a.products + a.scraped) || b.views - a.views);
    const storeMap = new Map();
    const slot = (id) => { const x = storeMap.get(id) || { platform: id, offers: 0, products: new Set(), ratingSum: 0, rated: 0, scraped_offers: 0, scraped_products: new Set(), last_at: null }; storeMap.set(id, x); return x; };
    for (const p of products) for (const s of p.sources || []) {
      const x = slot(s.platform); x.offers++; x.products.add(p.id);
      if (Number.isFinite(Number(s.rating))) { x.ratingSum += Number(s.rating); x.rated++; }
    }
    for (const o of offers) {
      const x = slot(o.platform); x.scraped_offers++; x.scraped_products.add(o.fingerprint || o.id);
      if (!x.last_at || timeOf(o.fetched_at) >= timeOf(x.last_at)) x.last_at = o.fetched_at;
    }
    const stores = [...storeMap.values()].map((s) => ({ platform: s.platform, offers: s.offers, products: s.products.size, scraped_offers: s.scraped_offers, scraped_products: s.scraped_products.size, rating: s.rated ? +(s.ratingSum / s.rated).toFixed(1) : null, last_at: s.last_at })).sort((a, b) => (b.offers + b.scraped_offers) - (a.offers + a.scraped_offers));
    const brandMap = new Map();
    const brandSlot = (name) => { const key = normKey(name); const x = brandMap.get(key) || { name, products: 0, scraped: 0, views: 0, price: 0, priced: 0 }; brandMap.set(key, x); return x; };
    for (const p of products) {
      const name = p.brand || brandOf(p); if (!name) continue;
      const x = brandSlot(name); x.products++; x.views += p.views || 0;
      const priced = card(p, cat.catMap); if (priced?.lowest_pkr) { x.price += priced.lowest_pkr; x.priced++; }
    }
    for (const s of scraped) {
      const name = s.brand || brandOf(s); if (!name) continue;
      const x = brandSlot(name); x.scraped++;
      if (Number(s.price) > 0) { x.price += toPKR(Number(s.price), s.currency); x.priced++; }
    }
    const brands = [...brandMap.values()].map((x) => ({ name: x.name, products: x.products, scraped: x.scraped, views: x.views, avg_price_pkr: x.priced ? Math.round(x.price / x.priced) : null })).sort((a, b) => (b.products + b.scraped) - (a.products + a.scraped) || b.views - a.views).slice(0, 12);
    const trending = [...queries.values()].map((x) => { const before = prevQueries.get(x.key) || 0; return { ...x, prev: before, delta: before ? Math.round(((x.n - before) / before) * 100) : x.n ? 100 : 0 }; }).sort((a, b) => b.delta - a.delta || b.n - a.n).slice(0, 8);
    const most_compared = comboRows({ comparisons, cat, scraped, offers, range: { from: start, to: Infinity } }).slice(0, 8);
    const src = new Map();
    for (const l of scrapeLogs) {
      const x = src.get(l.source) || { source: l.source, total: 0, ok: 0, failed: 0, empty: 0, items: 0, last_at: null, last_error: '' };
      x.total++; if (l.status === 'ok') x.ok++; else if (l.status === 'failed') { x.failed++; x.last_error = l.error || x.last_error; } else x.empty++;
      x.items += Number(l.items) || 0;
      if (!x.last_at || timeOf(l.fetched_at) >= timeOf(x.last_at)) x.last_at = l.fetched_at;
      src.set(l.source, x);
    }
    for (const s of sourceStatus) {
      const x = src.get(s.source) || { source: s.source, total: 0, ok: 0, failed: 0, empty: 0, items: 0, last_at: null, last_error: '' };
      x.health_ok = s.ok; x.last_error = s.last_error || x.last_error; x.last_check = s.last_check;
      src.set(s.source, x);
    }
    const sources = [...src.values()].map((x) => ({ ...x, success_rate: x.total ? pct(x.ok, x.total) : 0 })).sort((a, b) => b.total - a.total);
    const delta = (now, before) => (before ? Math.round(((now - before) / before) * 100) : now ? 100 : 0);
    return {
      days, series, weekly,
      totals: {
        ...totals, brands: brands.length, scraped: scraped.length, offers: offers.length,
        coverage: pct(totals.dataset, totals.chats), zero_rate: pct(totals.zero, totals.searches), scrape_share: pct(totals.scrape, totals.searches),
        avg_results: totals.searches ? Math.round((totals.results / totals.searches) * 10) / 10 : 0,
      },
      deltas: { searches: delta(totals.searches, prev.searches), chats: delta(totals.chats, prev.chats), signups: delta(totals.signups, prev.signups), comparisons: delta(totals.comparisons, prev.comparisons) },
      top_searches: [...queries.values()].sort((a, b) => b.n - a.n).slice(0, 8),
      trending, intents: [...intents].map(([intent, n]) => ({ intent, n })).sort((a, b) => b.n - a.n).slice(0, 8),
      categories, brands, stores: stores.slice(0, 8), sources, most_compared,
    };
  });

  // ── most searched comparisons collected by the live / link / scrape routes
  route('GET', '/admin/most-searched', async (c) => {
    requireAdmin(c);
    const days = [7, 14, 30, 90, 0].includes(int(c.query.days, 30)) ? int(c.query.days, 30) : 30;
    const kind = ['all', 'scrape', 'live', 'link', 'catalogue'].includes(String(c.query.kind || '')) ? String(c.query.kind) : 'scrape';
    const start = days ? timeOf(`${lastDays(days)[0]}T00:00:00.000Z`) : 0;
    const range = { from: start, to: Infinity };
    const [history, users, comparisons, scraped, offers, cat] = await Promise.all([
      c.db.list('history', null, { desc: true, limit: 3000 }), c.db.list('users'), c.db.list('comparisons', null, { desc: true, limit: 1000 }),
      c.db.list('scraped', null, { desc: true, limit: 1000 }), c.db.list('offers', null, { desc: true, limit: 2000 }), loadCatalog(c.db, { all: true }),
    ]);
    const who = new Map(users.map((u) => [u.id, u.name]));
    const matches = (h) => kind === 'all' ? true : kind === 'scrape' ? ['live', 'link', 'scrape'].includes(h.kind) : kind === 'catalogue' ? h.kind === 'search' : h.kind === kind;
    const rows = history.filter((h) => timeOf(h.created_at) >= start && matches(h));
    const queryStores = (query) => {
      const map = new Map();
      for (const o of offers) if (overlaps(query, o.title)) map.set(o.platform, (map.get(o.platform) || 0) + 1);
      for (const s of scraped) if (overlaps(query, s.name)) map.set(s.source, (map.get(s.source) || 0) + 1);
      return [...map].map(([platform, n]) => ({ platform, n })).sort((a, b) => b.n - a.n).slice(0, 3);
    };
    const map = new Map();
    for (const h of rows) {
      const key = normKey(h.query); if (!key) continue;
      const x = map.get(key) || { query: h.query, n: 0, results: 0, zero: 0, live: 0, link: 0, scrape: 0, catalogue: 0, last_at: h.created_at, last_user: who.get(h.user_id) || 'Guest' };
      x.n++; x.results += Number(h.results) || 0; if (!h.results) x.zero++;
      if (h.kind === 'live') x.live++; else if (h.kind === 'link') x.link++; else if (h.kind === 'scrape') x.scrape++; else x.catalogue++;
      if (timeOf(h.created_at) >= timeOf(x.last_at)) { x.last_at = h.created_at; x.last_user = who.get(h.user_id) || 'Guest'; }
      map.set(key, x);
    }
    const items = [...map.values()].sort((a, b) => b.n - a.n || timeOf(b.last_at) - timeOf(a.last_at)).slice(0, 40).map((x, i) => {
      const slug = categorySlugOf(x.query);
      return { ...x, rank: i + 1, avg_results: Math.round((x.results / x.n) * 10) / 10, success: pct(x.n - x.zero, x.n), category: cat.cats.find((cc) => cc.slug === slug)?.name || 'Uncategorised', top_stores: queryStores(x.query) };
    });
    const combos = comboRows({ comparisons, cat, scraped, offers, range });
    const byCat = new Map();
    for (const x of combos) { const k = x.category || 'Uncategorised'; const b = byCat.get(k) || { category: k, combos: 0, searches: 0 }; b.combos++; b.searches += x.n; byCat.set(k, b); }
    const storeTotals = new Map();
    for (const o of offers) if (o.platform) storeTotals.set(o.platform, (storeTotals.get(o.platform) || 0) + 1);
    for (const s of scraped) if (s.source && !storeTotals.has(s.source)) storeTotals.set(s.source, 0);
    for (const p of cat.products) for (const s of p.sources || []) if (s.platform) storeTotals.set(s.platform, (storeTotals.get(s.platform) || 0) + 1);
    const top_stores = [...storeTotals].map(([platform, n]) => ({ platform, n })).sort((a, b) => b.n - a.n).slice(0, 6);
    const allScrape = history.filter((h) => ['live', 'link', 'scrape'].includes(h.kind));
    const recent = history.filter((h) => h.kind !== 'search' && timeOf(h.created_at) >= start).slice(0, 12).map((h) => ({ ...h, user: who.get(h.user_id) || 'Guest' }));
    return {
      items, combos, by_category: [...byCat.values()].sort((a, b) => b.searches - a.searches), top_stores,
      total: rows.length, unique: map.size, recent,
      summary: { scrape: allScrape.length, zero: rows.filter((h) => !h.results).length, zero_rate: pct(rows.filter((h) => !h.results).length, rows.length), results: rows.reduce((s, h) => s + (Number(h.results) || 0), 0), compared: comparisons.length, combos: combos.length },
    };
  });

  // ── chatbot alerts: questions the SmartCompare dataset could not answer
  route('GET', '/admin/chatbot-alerts', async (c) => {
    requireAdmin(c);
    const [chats, users] = await Promise.all([c.db.list('chat', null, { desc: true, limit: 4000 }), c.db.list('users')]);
    const who = new Map(users.map((u) => [u.id, u.name]));
    const questions = chats.filter((m) => m.role === 'user');
    const byKey = new Map();
    for (const q of questions) {
      const key = normKey(q.message); if (!key) continue;
      const x = byKey.get(key) || { question: q.message, n: 0, last_at: q.created_at, last_user: who.get(q.user_id) || 'Guest', sessions: new Set(), intents: new Map(), sources: new Map() };
      x.n++; if (timeOf(q.created_at) >= timeOf(x.last_at)) { x.last_at = q.created_at; x.last_user = who.get(q.user_id) || 'Guest'; }
      x.sessions.add(q.session_id); x.intents.set(q.intent || 'chat', (x.intents.get(q.intent || 'chat') || 0) + 1); x.sources.set(q.source || 'unknown', (x.sources.get(q.source || 'unknown') || 0) + 1);
      byKey.set(key, x);
    }
    const intents = new Map(), sources = new Map();
    for (const q of questions) { intents.set(q.intent || 'chat', (intents.get(q.intent || 'chat') || 0) + 1); sources.set(q.source || 'unknown', (sources.get(q.source || 'unknown') || 0) + 1); }
    const items = [...byKey.values()].map((x) => {
      const source = [...x.sources].sort((a, b) => b[1] - a[1])[0]?.[0] || 'unknown';
      const intent = [...x.intents].sort((a, b) => b[1] - a[1])[0]?.[0] || 'chat';
      const trained = datasetAnswer(source) && intent !== 'unknown';
      return { question: x.question, n: x.n, last_at: x.last_at, last_user: x.last_user, sessions: x.sessions.size, intent, source, trained, severity: intent === 'unknown' ? 'high' : trained ? 'ok' : 'medium' };
    }).filter((x) => !x.trained).sort((a, b) => (a.severity === b.severity ? b.n - a.n : a.severity === 'high' ? -1 : 1) || timeOf(b.last_at) - timeOf(a.last_at));
    const answered = questions.filter(isTrained).length;
    return {
      items: items.slice(0, 60), total: questions.length, unique: byKey.size, alerts: items.length, answered,
      coverage: pct(answered, questions.length), outside: questions.length - answered,
      intents: [...intents].map(([intent, n]) => ({ intent, n })).sort((a, b) => b.n - a.n),
      sources: [...sources].map(([source, n]) => ({ source, n })).sort((a, b) => b.n - a.n),
      sessions: new Set(questions.map((q) => q.session_id)).size,
    };
  });

  // ── users
  route('GET', '/admin/users', async (c) => { requireAdmin(c); return { items: (await c.db.list('users')).map((u) => ({ ...publicUser(u), is_active: u.is_active })) }; });
  route('PATCH', '/admin/users/:id', async (c) => {
    requireAdmin(c);
    const u = await c.db.get('users', c.params.id); if (!u) throw new HttpError(404, 'User not found.');
    const b = await c.body(); const patch = {};
    if (u.id === c.user.id && (b.role === 'user' || b.is_active === false)) throw new HttpError(400, 'You cannot demote or disable your own account.');
    if (['user', 'admin'].includes(b.role)) patch.role = b.role;
    if (typeof b.is_active === 'boolean') patch.is_active = b.is_active;
    if (['free', 'basic', 'premium'].includes(b.plan)) patch.plan = b.plan;
    const nu = await c.db.update('users', u.id, patch);
    await log(c, 'update user', `${u.email}: ${JSON.stringify(patch)}`);
    return { user: { ...publicUser(nu), is_active: nu.is_active } };
  });
  route('DELETE', '/admin/users/:id', async (c) => {
    requireAdmin(c);
    const u = await c.db.get('users', c.params.id); if (!u) throw new HttpError(404, 'User not found.');
    if (u.id === c.user.id) throw new HttpError(400, 'You cannot delete your own account.');
    for (const col of ['favorites', 'tracking', 'notifications', 'history', 'comparisons', 'subscriptions']) await c.db.removeWhere(col, { user_id: u.id });
    await c.db.remove('users', u.id); await log(c, 'delete user', u.email);
    return { ok: true };
  });

  // ── products
  route('GET', '/admin/products', async (c) => {
    requireAdmin(c);
    const { products, catMap } = await loadCatalog(c.db, { all: true });
    const q = String(c.query.q || '').toLowerCase();
    return { items: products.filter((p) => !q || `${p.name} ${p.brand}`.toLowerCase().includes(q)).map((p) => card(p, catMap)) };
  });
  route('GET', '/admin/products/:id', async (c) => {
    requireAdmin(c);
    const p = await c.db.get('products', c.params.id); if (!p) throw new HttpError(404, 'Product not found.');
    return { product: p };
  });
  route('POST', '/admin/products', async (c) => {
    requireAdmin(c);
    const data = await productFromBody(c, await c.body(), null);
    const p = await c.db.insert('products', { ...data, is_active: true, views: 0 });
    await log(c, 'create product', p.name); return { product: p };
  });
  route('PUT', '/admin/products/:id', async (c) => {
    requireAdmin(c);
    const prev = await c.db.get('products', c.params.id); if (!prev) throw new HttpError(404, 'Product not found.');
    const p = await c.db.update('products', prev.id, await productFromBody(c, await c.body(), prev));
    await log(c, 'update product', p.name); return { product: p };
  });
  route('POST', '/admin/products/:id/toggle', async (c) => {
    requireAdmin(c);
    const p = await c.db.get('products', c.params.id); if (!p) throw new HttpError(404, 'Product not found.');
    const np = await c.db.update('products', p.id, { is_active: !p.is_active });
    await log(c, np.is_active ? 'restore product' : 'deactivate product', p.name); return { is_active: np.is_active };
  });
  route('DELETE', '/admin/products/:id', async (c) => {
    requireAdmin(c);
    const p = await c.db.get('products', c.params.id); if (!p) throw new HttpError(404, 'Product not found.');
    await c.db.remove('products', p.id);
    for (const col of ['favorites', 'tracking']) await c.db.removeWhere(col, { product_id: p.id });
    await log(c, 'delete product', p.name); return { ok: true };
  });

  // ── categories (dynamic: real catalogue + scraped + comparison usage)
  route('GET', '/admin/categories', async (c) => {
    requireAdmin(c);
    const [{ products, cats }, scraped, comparisons] = await Promise.all([
      loadCatalog(c.db, { all: true }), c.db.list('scraped', null, { desc: true, limit: 800 }), c.db.list('comparisons', null, { desc: true, limit: 500 }),
    ]);
    const scrapedBy = new Map();
    for (const s of scraped) {
      const slug = s.category || categorySlugOf(s.name); if (!slug) continue;
      const x = scrapedBy.get(slug) || { count: 0, brands: new Map(), price: 0, priced: 0 };
      x.count++; const b = s.brand || brandOf(s); if (b) x.brands.set(b, (x.brands.get(b) || 0) + 1);
      if (Number(s.price) > 0) { x.price += toPKR(Number(s.price), s.currency); x.priced++; }
      scrapedBy.set(slug, x);
    }
    const comparedIds = new Set();
    for (const cp of comparisons) for (const i of Array.isArray(cp.items) ? cp.items : []) if (i.kind === 'catalog') comparedIds.add(i.id);
    return {
      items: cats.sort((a, b) => a.sort_order - b.sort_order).map((x) => {
        const mine = products.filter((p) => p.category_id === x.id), live = scrapedBy.get(x.slug);
        return {
          ...x, count: mine.length, active: mine.filter((p) => p.is_active).length,
          compared: mine.filter((p) => comparedIds.has(p.id)).length, views: mine.reduce((s, p) => s + (p.views || 0), 0),
          scraped: live?.count || 0, avg_price_pkr: live?.priced ? Math.round(live.price / live.priced) : null,
          brands: live ? [...live.brands].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name]) => name) : [],
        };
      }),
    };
  });
  route('POST', '/admin/categories', async (c) => {
    requireAdmin(c);
    const b = await c.body();
    const name = str(b.name, 60); if (name.length < 2) throw new HttpError(400, 'Category name is required.');
    const slug = slugify(b.slug || name); if (!slug) throw new HttpError(400, 'Invalid category name.');
    const all = await c.db.list('categories');
    const dup = all.find((x) => x.slug === slug && x.id !== int(b.id, 0));
    if (dup) throw new HttpError(409, 'A category with this name already exists.');
    const data = { name, slug, icon: str(b.icon, 8) || '📦', description: str(b.description, 200) };
    const row = b.id ? await c.db.update('categories', int(b.id, 0), data) : await c.db.insert('categories', { ...data, image: '', sort_order: all.length + 1, is_active: true });
    if (!row) throw new HttpError(404, 'Category not found.');
    await log(c, b.id ? 'update category' : 'create category', name); return { category: row };
  });
  route('POST', '/admin/categories/:id/toggle', async (c) => {
    requireAdmin(c);
    const x = await c.db.get('categories', c.params.id); if (!x) throw new HttpError(404, 'Category not found.');
    return { is_active: (await c.db.update('categories', x.id, { is_active: !x.is_active })).is_active };
  });
  route('DELETE', '/admin/categories/:id', async (c) => {
    requireAdmin(c);
    const x = await c.db.get('categories', c.params.id); if (!x) throw new HttpError(404, 'Category not found.');
    if ((await c.db.list('products')).some((p) => p.category_id === x.id)) throw new HttpError(409, 'Move or delete the products in this category first.');
    await c.db.remove('categories', x.id); await log(c, 'delete category', x.name); return { ok: true };
  });

  // ── contact messages
  route('GET', '/admin/messages', async (c) => { requireAdmin(c); return { items: await c.db.list('contacts', null, { desc: true }) }; });
  route('PATCH', '/admin/messages/:id', async (c) => {
    requireAdmin(c);
    const status = (await c.body()).status;
    if (!['unread', 'read', 'replied'].includes(status)) throw new HttpError(400, 'Invalid status.');
    const m = await c.db.update('contacts', c.params.id, { status }); if (!m) throw new HttpError(404, 'Message not found.');
    return { message: m };
  });
  route('DELETE', '/admin/messages/:id', async (c) => { requireAdmin(c); if (!(await c.db.remove('contacts', c.params.id))) throw new HttpError(404, 'Message not found.'); return { ok: true }; });

  // ── payments
  route('GET', '/admin/payments', async (c) => {
    requireAdmin(c);
    const [items, users] = await Promise.all([c.db.list('payments', null, { desc: true }), c.db.list('users')]);
    const rows = items.map((p) => ({ ...p, user_name: users.find((u) => u.id === p.user_id)?.name || 'Deleted user' }));
    return { items: rows, total: rows.filter((p) => p.status === 'completed').reduce((s, p) => s + p.amount, 0) };
  });
  route('POST', '/admin/payments/:id/refund', async (c) => {
    requireAdmin(c);
    const p = await c.db.get('payments', c.params.id); if (!p) throw new HttpError(404, 'Payment not found.');
    if (p.status !== 'completed') throw new HttpError(400, 'Only completed payments can be refunded.');
    await c.db.update('payments', p.id, { status: 'refunded' }); await log(c, 'refund payment', p.reference); return { ok: true };
  });

  // ── chatbot logs (the page that was missing in the PHP version)
  route('GET', '/admin/chat-logs', async (c) => {
    requireAdmin(c);
    const [msgs, users] = await Promise.all([c.db.list('chat', null, { desc: true, limit: 400 }), c.db.list('users')]);
    const sessions = new Map();
    for (const m of msgs.reverse()) {
      if (!sessions.has(m.session_id)) sessions.set(m.session_id, { session_id: m.session_id, user: users.find((u) => u.id === m.user_id)?.name || 'Guest', messages: [] });
      const s = sessions.get(m.session_id); s.messages.push({ role: m.role, text: m.message, intent: m.intent, source: m.source, at: m.created_at }); s.last_at = m.created_at;
    }
    return { sessions: [...sessions.values()].sort((a, b) => b.last_at.localeCompare(a.last_at)), total: msgs.length };
  });
  route('DELETE', '/admin/chat-logs', async (c) => {
    requireAdmin(c);
    await c.db.removeWhere('chat', {});
    await log(c, 'clear chat logs'); return { ok: true };
  });
}
