import { html, raw, icon, S, actions, forms, toast, confirmDialog, openModal, closeModal, pkr, ago, dateStr, fmtNum, $, $$ } from '../core.js';
import { get, post, put, patch, del } from '../api.js';
import { go } from '../router.js';
import { kpi, barChart, lineChart, statusTag, img, emptyState, pagination } from '../components.js';
import { layout } from './dashboard.js';

const NAV = [['/admin', 'grid', 'Overview'], ['/admin/trends', 'trend', 'Trends'], ['/admin/most-searched', 'search', 'Most searched'], ['/admin/logs', 'clock', 'Logs'], ['/admin/activity', 'users', 'Activity history'], ['/admin/chatbot-alerts', 'alert', 'Chatbot alerts'], ['/admin/products', 'box', 'Products'], ['/admin/categories', 'tag', 'Categories'], ['/admin/users', 'user', 'Users'], ['/admin/messages', 'mail', 'Messages'], ['/admin/payments', 'card', 'Payments'], ['/admin/chatbot-logs', 'chat', 'Chatbot logs'], ['/admin/api-keys', 'key', 'API keys'], ['/admin/database', 'db', 'Database']];
const adm = (title, sub, body, right) => layout(NAV, title, sub, body, right);
const reload = () => go(location.pathname + location.search, { replace: true });
const pctText = (a, b) => `${b ? Math.round((Number(a || 0) / Number(b)) * 100) : 0}%`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const tryDo = async (fn, ok) => { try { await fn(); if (ok) toast(ok); return true; } catch (e) { toast(e.message, 'err'); return false; } };

export async function overview(ctx) {
  ctx.title = 'Admin';
  const d = await get('/admin/stats'), c = d.counts, i = d.insights || {};
  const top = i.top_searches?.[0];
  return adm('Admin overview', 'Live numbers from your database.', html`
    ${d.default_password && html`<div class="alert warn">${icon('alert', 18)}<div><b>Change the default admin password.</b> Anyone who knows the default login can take over the site. <a href="/dashboard/settings">Change it now</a></div></div>`}
    <div class="grid kpis">${kpi('users', 'Users', fmtNum(c.users))}${kpi('box', 'Active products', c.products)}${kpi('mail', 'Unread messages', c.unread)}${kpi('dollar', 'Revenue (sandbox)', pkr(c.revenue))}${kpi('search', 'Searches', fmtNum(c.searches))}${kpi('chat', 'Chat questions', fmtNum(c.chats))}</div>
    <div class="pcols"><div class="card sec-card"><h2>Sign-ups</h2><p class="muted small">Last 7 days</p>${barChart(d.signups)}</div><div class="card sec-card"><h2>Searches</h2><p class="muted small">Last 7 days</p>${barChart(d.searches)}</div></div>
    <div class="pcols"><div class="card sec-card"><h2>Top products</h2><ul class="list">${d.top_products.map((p) => html`<li><a href="/product/${p.id}">${p.name}</a><span class="muted small">${fmtNum(p.views)} views</span></li>`)}</ul></div>
      <div class="card sec-card"><h2>Plans</h2><ul class="list">${Object.entries(d.plans).map(([k, v]) => html`<li><span>${k}</span><b>${v}</b></li>`)}</ul></div></div>
    <div class="pcols"><div class="card sec-card"><h2>Newest users</h2><ul class="list">${d.recent_users.map((u) => html`<li><span>${u.name}<div class="muted small">${u.email}</div></span><span class="muted small">${ago(u.created_at)}</span></li>`)}</ul></div>
      <div class="card sec-card"><h2>Unread messages</h2>${d.unread_messages.length ? html`<ul class="list">${d.unread_messages.map((m) => html`<li><span>${m.subject}<div class="muted small">${m.name}</div></span><a href="/admin/messages">Open</a></li>`)}</ul>` : html`<p class="muted">Inbox zero 🎉</p>`}</div></div>
    <div class="card sec-card"><div class="sec-head"><h2>Monitoring &amp; reports</h2><span class="muted small">Live from your database</span></div>
      <div class="grid quick-links">
        <a class="quick" href="/admin/trends"><span class="quick-ic">${icon('trend', 19)}</span><span class="quick-b"><b>Trends</b><small>${fmtNum(c.searches)} searches · ${pctText(i.scrape_searches, c.searches)} scraped</small></span>${icon('arrow', 15)}</a>
        <a class="quick" href="/admin/most-searched"><span class="quick-ic">${icon('search', 19)}</span><span class="quick-b"><b>Most searched</b><small>${top ? `${top.query} · ${top.n}×` : 'No searches yet'}</small></span>${icon('arrow', 15)}</a>
        <a class="quick" href="/admin/logs"><span class="quick-ic">${icon('clock', 19)}</span><span class="quick-b"><b>Logs</b><small>${fmtNum(i.logs_today || 0)} today · full audit trail</small></span>${icon('arrow', 15)}</a>
        <a class="quick" href="/admin/activity"><span class="quick-ic">${icon('users', 19)}</span><span class="quick-b"><b>Activity history</b><small>${fmtNum(c.users)} users · searches, chats &amp; saves</small></span>${icon('arrow', 15)}</a>
        <a class="quick ${i.training_alerts ? 'warn' : ''}" href="/admin/chatbot-alerts"><span class="quick-ic">${icon(i.training_alerts ? 'alert' : 'chat', 19)}</span><span class="quick-b"><b>Chatbot alerts</b><small>${i.training_alerts ? `${fmtNum(i.training_alerts)} question${i.training_alerts === 1 ? '' : 's'} to train` : 'Dataset coverage complete'}</small></span>${icon('arrow', 15)}</a>
        <a class="quick" href="/admin/categories"><span class="quick-ic">${icon('tag', 19)}</span><span class="quick-b"><b>Product categories</b><small>${fmtNum(i.categories || 0)} categories · ${fmtNum(c.products)} active products</small></span>${icon('arrow', 15)}</a>
      </div></div>
    <div class="card sec-card"><h2>Recent admin activity</h2>${d.logs.length ? html`<ul class="list">${d.logs.map((l) => html`<li><span><b>${l.action}</b> <span class="muted">${l.details}</span></span><span class="muted small">${l.admin_name} · ${ago(l.created_at)}</span></li>`)}</ul>` : html`<p class="muted">No activity yet.</p>`}</div>`);
}

// ───────── logs
const LOG_TYPES = [['all', 'All', 'grid'], ['search', 'Searches', 'search'], ['scraping', 'Scraping', 'globe'], ['comparison', 'Comparisons', 'scale'], ['chatbot', 'Chatbot', 'chat'], ['admin', 'Admin actions', 'shield'], ['error', 'Errors', 'alert']];
const LOG_TAG = { search: 'info', scraping: 'live', comparison: 'info', chatbot: 'ok', admin: 'warn', error: 'bad' };
const logStatus = (s) => ({ ok: 'ok', failed: 'bad', empty: 'warn' }[s] || 'info');
export async function logs(ctx) {
  ctx.title = 'Admin · Logs';
  const page = Math.max(1, parseInt(ctx.query.page, 10) || 1);
  const q = ctx.query.q || '', type = LOG_TYPES.some(([k]) => k === ctx.query.type) ? ctx.query.type : 'all', status = ctx.query.status || '';
  const from = ctx.query.from || '', to = ctx.query.to || '';
  const p = new URLSearchParams(); if (q) p.set('q', q); if (type && type !== 'all') p.set('type', type); if (status) p.set('status', status); if (from) p.set('from', from); if (to) p.set('to', to);
  const qs = p.toString() ? `&${p}` : '';
  const d = await get(`/admin/logs?page=${page}${qs}`);
  const href = (n) => `/admin/logs?page=${n}${qs}`;
  const link = (patch) => { const x = new URLSearchParams(p); for (const [k, v] of Object.entries(patch)) { if (v) x.set(k, v); else x.delete(k); } return `/admin/logs${x.toString() ? `?${x}` : ''}`; };
  return adm('Logs', `${fmtNum(d.total)} ${d.total === 1 ? 'entry' : 'entries'}${q || type !== 'all' || status || from || to ? ' matching your filters' : ''}`, html`
    <div class="grid kpis">${kpi('clock', 'Total entries', fmtNum(d.stats.total))}${kpi('zap', 'Today', fmtNum(d.stats.today))}${kpi('globe', 'Scrape success', `${d.stats.success_rate}%`, `${fmtNum(d.stats.scrapes)} attempts`)}${kpi('alert', 'Errors', fmtNum(d.stats.errors), 'failed scrapes & source errors')}</div>
    <div class="chips">${d.types.map((t) => { const meta = LOG_TYPES.find(([k]) => k === t.id) || [t.id, t.id, 'clock']; return html`<a class="chip ${t.id === type ? 'on' : ''}" href="${link({ type: t.id === 'all' ? '' : t.id, page: '' })}">${icon(meta[2], 14)} ${meta[1]} <b>${fmtNum(t.n)}</b></a>`; })}</div>
    <form class="filterbar card" data-form="logs-filter" role="search">
      <input name="q" placeholder="Search search terms, sources, users or errors…" value="${q}" aria-label="Search logs">
      <select name="type" aria-label="Filter by type">${LOG_TYPES.map(([k, l]) => html`<option value="${k}" ${k === type ? raw('selected') : ''}>${l}</option>`)}</select>
      <select name="status" aria-label="Filter by status"><option value="">All statuses</option>${['ok', 'empty', 'failed'].map((s) => html`<option value="${s}" ${s === status ? raw('selected') : ''}>${s}</option>`)}</select>
      <label class="muted small">From <input type="date" name="from" value="${from}"></label>
      <label class="muted small">To <input type="date" name="to" value="${to}"></label>
      <button class="btn primary sm">${icon('filter', 15)} Filter</button>${(q || type !== 'all' || status || from || to) && html`<a class="btn ghost sm" href="/admin/logs">Clear</a>`}
    </form>
    ${d.items.length ? html`<div class="card"><div class="tablewrap"><table class="table logs-table"><thead><tr><th>When</th><th>Type</th><th>Event</th><th class="hide-sm">User / source</th><th>Status</th></tr></thead><tbody>${d.items.map((l) => html`<tr><td class="nowrap"><b>${ago(l.at)}</b><div class="muted small">${dateStr(l.at)}</div></td><td><span class="tag ${LOG_TAG[l.type] || 'info'}">${l.type}</span></td><td class="wrap-cell"><b>${l.title}</b><div class="muted small">${l.detail}</div></td><td class="hide-sm"><b>${l.user || '—'}</b><div class="muted small">${l.source || ''}${l.ip ? ` · ${l.ip}` : ''}</div></td><td><span class="tag ${logStatus(l.status)}">${l.status}</span></td></tr>`)}</tbody></table></div></div>${pagination(d.page, d.pages, href)}` : html`<div class="card">${emptyState('clock', 'No matching logs', 'Try a different type, status, date range or search term.')}</div>`}`, d.stats.admin_actions ? html`<button class="btn ghost danger-t" data-action="logs-clear">${icon('trash', 16)} Clear admin actions</button>` : '');
}
forms['logs-filter'] = (f) => { const d = Object.fromEntries(new FormData(f)); const p = new URLSearchParams(); for (const k of ['q', 'type', 'status', 'from', 'to']) if (d[k] && d[k].trim && d[k].trim()) p.set(k, d[k].trim()); go(`/admin/logs${p.toString() ? `?${p}` : ''}`); };
actions['logs-clear'] = async () => { if (!(await confirmDialog('Delete all admin action logs? Searches, scraping logs and chatbot history stay intact.'))) return; if (await tryDo(() => del('/admin/logs?scope=admin'), 'Admin logs cleared')) reload(); };

// ───────── activity history
const ACT = { all: ['All activity', 'grid'], search: ['Catalogue', 'search'], scrape: ['Live scrapes', 'globe'], link: ['Product links', 'link'], view: ['Product views', 'eye'], store: ['Store fetches', 'globe'], chat: ['Chatbot', 'chat'], favorite: ['Favourites', 'heart'], comparison: ['Comparisons', 'scale'], alert: ['Price alerts', 'bell'], admin: ['Admin', 'shield'], account: ['Sign-ups', 'user'], error: ['Errors', 'alert'] };
const ACT_IC = Object.fromEntries(Object.entries(ACT).map(([k, v]) => [k, v[1]]));
const ACT_TAG = (t) => ({ admin: 'warn', scrape: 'live', link: 'live', store: 'live', error: 'bad', chat: 'ok', comparison: 'ok' }[t] || 'info');
export async function activity(ctx) {
  ctx.title = 'Admin · Activity history';
  const type = ACT[ctx.query.type] ? ctx.query.type : 'all';
  const q = ctx.query.q || '', from = ctx.query.from || '', to = ctx.query.to || '';
  const page = Math.max(1, parseInt(ctx.query.page, 10) || 1);
  const p = new URLSearchParams(); if (q) p.set('q', q); if (from) p.set('from', from); if (to) p.set('to', to);
  const qs = p.toString() ? `&${p}` : '';
  const d = await get(`/admin/activity?page=${page}&type=${type}${qs}`);
  const href = (n) => `/admin/activity?page=${n}&type=${type}${qs}`;
  const chip = (k, label, ic) => html`<a class="chip ${k === type ? 'on' : ''}" href="/admin/activity?type=${k}${qs}">${icon(ic, 14)} ${label} <b>${fmtNum(d.counts[k] || 0)}</b></a>`;
  return adm('Activity history', 'Every search, product view, store fetch, chat, saved item and admin action in one live timeline.', html`
    <div class="chips">${Object.entries(ACT).map(([k, [label, ic]]) => chip(k, label, ic))}</div>
    <form class="filterbar card" data-form="activity-filter" role="search">
      <input name="q" placeholder="Search activity by user, product, query or detail…" value="${q}" aria-label="Search activity">
      <label class="muted small">From <input type="date" name="from" value="${from}"></label>
      <label class="muted small">To <input type="date" name="to" value="${to}"></label>
      <input type="hidden" name="type" value="${type}">
      <button class="btn primary sm">${icon('filter', 15)} Filter</button>${(q || from || to) && html`<a class="btn ghost sm" href="/admin/activity?type=${type}">Clear</a>`}
    </form>
    ${d.items.length ? html`<div class="card timeline-card"><ol class="timeline">${d.items.map((e) => html`<li class="tl-item tl-${e.type}">
      <span class="tl-ic">${icon(ACT_IC[e.type] || 'clock', 17)}</span>
      <div class="tl-body"><div class="tl-top"><b class="tl-title">${e.title}</b><span class="tl-time">${ago(e.at)}</span></div>
        <div class="tl-meta"><span class="tag ${ACT_TAG(e.type)}">${(ACT[e.type] || [e.type])[0]}</span><span class="muted small">${e.meta}</span><span class="tl-user">${icon('user', 13)} ${e.user}</span></div>
      </div></li>`)}</ol></div>${pagination(d.page, d.pages, href)}` : html`<div class="card">${emptyState('users', q || from || to ? 'No matching activity' : 'Nothing here yet', q || from || to ? 'Try another search term, date range or filter.' : 'Searches, views, chats, favourites and admin actions will appear here as users use the site.')}</div>`}`);
}
forms['activity-filter'] = (f) => { const d = Object.fromEntries(new FormData(f)); const p = new URLSearchParams(); p.set('type', d.type); for (const k of ['q', 'from', 'to']) if (d[k] && d[k].trim()) p.set(k, d[k].trim()); go(`/admin/activity?${p}`); };

// ───────── trends
const deltaText = (n) => `${n > 0 ? '▲ +' : n < 0 ? '▼ ' : '• '}${Math.abs(n)}% vs previous`;
const deltaTag = (n) => html`<span class="delta ${n > 0 ? 'up' : n < 0 ? 'down' : ''}">${deltaText(n)}</span>`;
const priceTxt = (n) => (Number(n) ? `PKR ${fmtNum(Math.round(n))}` : '—');
export async function trends(ctx) {
  ctx.title = 'Admin · Trends';
  const days = [7, 14, 30, 90].includes(Number(ctx.query.days)) ? Number(ctx.query.days) : 14;
  const d = await get(`/admin/trends?days=${days}`);
  const t = d.totals, maxCat = Math.max(1, ...d.categories.map((c) => c.products + (c.scraped || 0))), maxIntent = Math.max(1, ...d.intents.map((x) => x.n));
  const maxBrand = Math.max(1, ...d.brands.map((b) => b.products + b.scraped));
  return adm('Trends & analytics', `SmartCompare usage trends for the last ${days} days, compared with the previous ${days} days. Not global market data.`, html`
    <div class="seg">${[7, 14, 30, 90].map((n) => html`<a class="${n === days ? 'on' : ''}" href="/admin/trends?days=${n}">${n} days</a>`)}</div>
    <div class="grid kpis">
      ${kpi('search', 'Searches', fmtNum(t.searches), `${fmtNum(t.scrape)} scraped · ${fmtNum(t.catalogue)} catalogue`)}
      ${kpi('chat', 'Chat questions', fmtNum(t.chats), `${t.coverage}% answered by dataset`)}
      ${kpi('users', 'Sign-ups', fmtNum(t.signups), deltaText(d.deltas.signups))}
      ${kpi('scale', 'Saved comparisons', fmtNum(t.comparisons), deltaText(d.deltas.comparisons))}
      ${kpi('box', 'Scraped products', fmtNum(t.scraped), `${fmtNum(t.offers)} live offers`)}
      ${kpi('alert', 'Zero-result searches', fmtNum(t.zero), `${t.zero_rate}% found nothing`)}
    </div>
    <div class="pcols">
      <div class="card sec-card"><h2>Searches per day</h2><p class="muted small">${deltaTag(d.deltas.searches)}</p>${lineChart(d.series.map((s) => ({ d: s.d, p: s.searches })), { h: 190, fmt: (n) => `${fmtNum(n)} searches` })}</div>
      <div class="card sec-card"><h2>Chatbot questions</h2><p class="muted small">${deltaTag(d.deltas.chats)}</p>${lineChart(d.series.map((s) => ({ d: s.d, p: s.chats })), { h: 190, fmt: (n) => `${fmtNum(n)} questions` })}</div>
    </div>
    <div class="pcols">
      <div class="card sec-card"><h2>Weekly searches</h2>${lineChart(d.weekly.map((w) => ({ d: w.w, p: w.searches })), { h: 170, fmt: (n) => `${fmtNum(n)} searches` })}</div>
      <div class="card sec-card"><h2>Scraping per day</h2>${lineChart(d.series.map((s) => ({ d: s.d, p: s.scrape })), { h: 170, fmt: (n) => `${fmtNum(n)} scrapes` })}</div>
    </div>
    <div class="pcols">
      <div class="card sec-card"><h2>Top searches</h2>${d.top_searches.length ? html`<ul class="list ranked">${d.top_searches.map((x) => html`<li><span><a href="/compare?find=${encodeURIComponent(x.query)}">${x.query}</a><div class="muted small">${fmtNum(x.n)} searches · ${fmtNum(x.results)} results${x.live ? ` · ${x.live} scraped` : ''}</div></span><b class="rank-pill">${fmtNum(x.n)}</b></li>`)}</ul>` : html`<p class="muted">No searches in this period.</p>`}</div>
      <div class="card sec-card"><h2>Trending searches</h2>${d.trending.length ? html`<ul class="list ranked">${d.trending.map((x) => html`<li><span><a href="/compare?find=${encodeURIComponent(x.query)}">${x.query}</a><div class="muted small">${fmtNum(x.n)} now · ${fmtNum(x.prev)} before</div></span><span class="delta ${x.delta > 0 ? 'up' : x.delta < 0 ? 'down' : ''}">${x.delta > 0 ? '▲ +' : x.delta < 0 ? '▼ ' : '• '}${Math.abs(x.delta)}%</span></li>`)}</ul>` : html`<p class="muted">No trend data yet.</p>`}</div>
    </div>
    <div class="pcols">
      <div class="card sec-card"><h2>Chat intents</h2>${d.intents.length ? html`<div class="meterlist">${d.intents.map((x) => html`<div class="meterrow"><span>${x.intent}</span><div class="meter"><i style="width:${Math.round((x.n / maxIntent) * 100)}%"></i></div><b>${fmtNum(x.n)}</b></div>`)}</div>` : html`<p class="muted">No chatbot questions yet.</p>`}</div>
      <div class="card sec-card"><h2>Categories</h2>${d.categories.length ? html`<div class="meterlist">${d.categories.map((c) => html`<div class="meterrow cat-meter"><span>${c.icon} ${c.name}</span><div class="meter"><i style="width:${Math.round(((c.products + (c.scraped || 0)) / maxCat) * 100)}%"></i></div><b>${fmtNum(c.products + (c.scraped || 0))}</b><small class="muted">${fmtNum(c.products)} cat · ${fmtNum(c.scraped || 0)} scraped${c.avg_price_pkr ? ` · ${priceTxt(c.avg_price_pkr)}` : ''}</small></div>`)}</div>` : html`<p class="muted">No categories yet.</p>`}</div>
    </div>
    <div class="pcols">
      <div class="card sec-card"><h2>Top brands</h2>${d.brands.length ? html`<div class="meterlist">${d.brands.map((b) => html`<div class="meterrow"><span>${b.name}</span><div class="meter"><i style="width:${Math.round(((b.products + b.scraped) / maxBrand) * 100)}%"></i></div><b>${fmtNum(b.products + b.scraped)}</b><small class="muted">${b.avg_price_pkr ? priceTxt(b.avg_price_pkr) : ''}</small></div>`)}</div>` : html`<p class="muted">No brand data yet.</p>`}</div>
      <div class="card sec-card"><h2>Store coverage</h2>${d.stores.length ? html`<div class="tablewrap"><table class="table"><thead><tr><th>Store</th><th>Offers</th><th>Scraped</th><th>Rating</th></tr></thead><tbody>${d.stores.map((s) => html`<tr><td><b>${s.platform}</b></td><td>${fmtNum(s.offers)}</td><td>${fmtNum(s.scraped_offers || 0)}</td><td>${s.rating ? `${s.rating} ★` : '—'}</td></tr>`)}</tbody></table></div>` : html`<p class="muted">No store offers yet.</p>`}</div>
    </div>
    <div class="card sec-card"><h2>Most compared products</h2>${d.most_compared.length ? html`<div class="tablewrap"><table class="table"><thead><tr><th>Comparison</th><th>Category</th><th>Times</th><th class="hide-sm">Top stores</th><th>Last</th></tr></thead><tbody>${d.most_compared.map((x) => html`<tr><td><b>${x.name}</b></td><td>${x.category}</td><td><b>${fmtNum(x.n)}</b></td><td class="hide-sm">${x.top_stores.map((s) => html`<span class="tag live">${s.platform} ${s.n}</span> `)}</td><td class="muted small nowrap">${ago(x.last_at)}</td></tr>`)}</tbody></table></div>` : html`<p class="muted">No saved comparisons in this period.</p>`}</div>`);
}

// ───────── most searched (live scraping + links)
const MS_KINDS = { scrape: ['Scraped', 'globe'], live: ['Live search', 'search'], link: ['Product links', 'link'], catalogue: ['Catalogue', 'box'], all: ['All', 'grid'] };
export async function mostSearched(ctx) {
  ctx.title = 'Admin · Most searched';
  const kind = MS_KINDS[ctx.query.kind] ? ctx.query.kind : 'scrape';
  const days = [7, 14, 30, 90, 0].includes(Number(ctx.query.days)) ? Number(ctx.query.days) : 30;
  const d = await get(`/admin/most-searched?kind=${kind}&days=${days}`);
  const totalSearches = d.items.reduce((s, x) => s + x.n, 0);
  return adm('Most searched', 'What visitors compare through live scraped store searches, product links and saved comparisons.', html`
    <div class="grid kpis">${kpi('globe', 'Scraped searches', fmtNum(d.summary.scrape), 'all time · live + links')}${kpi('search', 'In this table', fmtNum(totalSearches), `${fmtNum(d.unique)} unique terms`)}${kpi('alert', 'Zero-result searches', fmtNum(d.summary.zero), `${d.summary.zero_rate}% of filtered searches`)}${kpi('scale', 'Popular comparisons', fmtNum(d.combos.length), `${fmtNum(d.summary.compared)} saved comparisons`)}</div>
    <div class="chips">${Object.entries(MS_KINDS).map(([k, [label, ic]]) => html`<a class="chip ${k === kind ? 'on' : ''}" href="/admin/most-searched?kind=${k}&days=${days}">${icon(ic, 14)} ${label}</a>`)}</div>
    <form class="filterbar card" data-form="ms-filter">
      <span class="muted small"><b>${d.items.length}</b> term${d.items.length === 1 ? '' : 's'} shown</span>
      <input type="hidden" name="kind" value="${kind}">
      <select name="days" aria-label="Time range">${[[7, 'Last 7 days'], [14, 'Last 14 days'], [30, 'Last 30 days'], [90, 'Last 90 days'], [0, 'All time']].map(([v, l]) => html`<option value="${v}" ${Number(v) === days ? raw('selected') : ''}>${l}</option>`)}</select>
      <button class="btn primary sm">${icon('filter', 15)} Apply</button>
    </form>
    ${d.top_stores.length ? html`<div class="chips">${d.top_stores.map((s) => html`<span class="chip">${icon('globe', 14)} ${s.platform} <b>${fmtNum(s.n)}</b></span>`)}</div>` : ''}
    ${d.items.length ? html`<div class="card"><div class="tablewrap"><table class="table ms-table"><thead><tr><th>#</th><th>Search term</th><th>Category</th><th>Searches</th><th class="hide-sm">Source mix</th><th class="hide-sm">Top stores</th><th>Success</th><th class="hide-sm">Last searched</th><th></th></tr></thead><tbody>${d.items.map((x) => html`<tr>
      <td><b class="rank-pill">${x.rank}</b></td>
      <td><a href="/compare?find=${encodeURIComponent(x.query)}"><b>${x.query}</b></a><div class="muted small">last by ${x.last_user}</div></td>
      <td><span class="tag info">${x.category}</span></td>
      <td><b>${fmtNum(x.n)}</b></td>
      <td class="hide-sm"><div class="row gap wrap">${x.live ? html`<span class="tag live">${x.live} live</span>` : ''}${x.link ? html`<span class="tag info">${x.link} links</span>` : ''}${x.catalogue ? html`<span class="tag">${x.catalogue} catalogue</span>` : ''}</div></td>
      <td class="hide-sm">${x.top_stores.length ? x.top_stores.map((s) => html`<span class="tag live">${s.platform} ${s.n}</span> `) : html`<span class="muted">—</span>`}</td>
      <td><span class="tag ${x.success >= 80 ? 'ok' : x.success >= 40 ? 'warn' : 'bad'}">${x.success}%</span></td>
      <td class="hide-sm muted small nowrap">${ago(x.last_at)}</td>
      <td><a class="btn xs ghost" href="/compare?find=${encodeURIComponent(x.query)}" aria-label="Search again">${icon('search', 14)}</a></td></tr>`)}</tbody></table></div></div>` : html`<div class="card">${emptyState('globe', kind === 'catalogue' ? 'No catalogue searches yet' : kind === 'all' ? 'No searches yet' : 'No scraped searches yet', kind === 'catalogue' ? 'Catalogue searches will appear here as visitors browse your products.' : 'When visitors use live store search or paste product links, their comparisons will be ranked here.')}</div>`}
    <div class="pcols">
      <div class="card sec-card"><h2>Popular product combinations</h2>${d.combos.length ? html`<div class="tablewrap"><table class="table"><thead><tr><th>Comparison</th><th>Category</th><th>Times</th><th>Last</th></tr></thead><tbody>${d.combos.slice(0, 12).map((x) => html`<tr><td><b>${x.name}</b><div class="muted small">${x.top_stores.map((s) => html`<span class="tag live">${s.platform}</span> `)}${x.users ? `${x.users} user${x.users === 1 ? '' : 's'}` : ''}</div></td><td>${x.category}</td><td><b>${fmtNum(x.n)}</b></td><td class="muted small nowrap">${ago(x.last_at)}</td></tr>`)}</tbody></table></div>` : html`<p class="muted">Saved comparisons will be grouped here.</p>`}</div>
      <div class="card sec-card"><h2>Comparisons by category</h2>${d.by_category.length ? html`<ul class="list">${d.by_category.map((x) => html`<li><span>${x.category}</span><span><b>${fmtNum(x.searches)}</b> <span class="muted small">searches · ${fmtNum(x.combos)} combos</span></span></li>`)}</ul>` : html`<p class="muted">No comparisons yet.</p>`}</div>
    </div>
    <div class="pcols">
      <div class="card sec-card"><h2>Recent live activity</h2>${d.recent.length ? html`<ul class="list big">${d.recent.map((h) => html`<li><span><a href="/compare?find=${encodeURIComponent(h.query)}">${icon('search', 15)} ${h.query}</a><div class="muted small"><span class="tag ${h.kind === 'link' ? 'info' : 'live'}">${h.kind === 'link' ? 'link' : h.kind}</span> ${plural(h.results, 'result')} · ${h.user}</div></span><span class="muted small nowrap">${ago(h.created_at)}</span></li>`)}</ul>` : html`<p class="muted">No live searches yet.</p>`}</div>
      <div class="card sec-card"><h2>Opportunities</h2><p class="muted">Searches that returned no offers are the best candidates for new stores, API keys or catalogue products.</p>${d.items.filter((x) => x.zero).length ? html`<ul class="list">${d.items.filter((x) => x.zero).slice(0, 8).map((x) => html`<li><a href="/compare?find=${encodeURIComponent(x.query)}">${x.query}</a><span class="tag bad">${x.zero} empty</span></li>`)}</ul>` : html`<p class="muted">Every filtered search returned at least one offer. 🎉</p>`}</div>
    </div>`);
}
forms['ms-filter'] = (f) => { const d = Object.fromEntries(new FormData(f)); go(`/admin/most-searched?kind=${encodeURIComponent(d.kind)}&days=${encodeURIComponent(d.days)}`); };

// ───────── chatbot training alerts
export async function chatbotAlerts(ctx) {
  ctx.title = 'Admin · Chatbot alerts';
  const d = await get('/admin/chatbot-alerts');
  const srcTag = (s) => ({ knowledge: 'ok', nlp: 'ok', llm: 'warn', wikipedia: 'info', duckduckgo: 'info' }[s] || '');
  const external = d.sources.filter((s) => ['llm', 'wikipedia', 'duckduckgo'].includes(s.source)).reduce((s, x) => s + x.n, 0);
  return adm('Chatbot alerts', 'Questions Albert AI could not answer from the SmartCompare dataset — review and add them to the training data.', html`
    <div class="grid kpis">${kpi('chat', 'Questions', fmtNum(d.total), `${fmtNum(d.sessions)} sessions`)}${kpi('shield', 'Dataset coverage', `${d.coverage}%`, `${fmtNum(d.answered)} answered from SmartCompare data`)}${kpi('alert', 'Needs training', fmtNum(d.alerts), 'unique questions outside the dataset')}${kpi('globe', 'External answers', fmtNum(external), 'AI, Wikipedia or DuckDuckGo')}</div>
    <div class="card sec-card coverage-card"><div class="row between center-y wrap gap"><div><h2>Dataset coverage</h2><p class="muted">The share of chat questions answered by the built-in SmartCompare dataset (catalogue, shopping knowledge and calculators) without falling back to an external source.</p></div><b class="coverage-num">${d.coverage}%</b></div>
      <div class="meter lg"><i style="width:${d.coverage}%"></i></div>
      <div class="row gap wrap">${d.sources.length ? d.sources.map((s) => html`<span class="tag ${srcTag(s.source)}">${s.source} · ${fmtNum(s.n)}</span>`) : html`<span class="muted small">No questions logged yet.</span>`}</div></div>
    <div class="pcols">
      <div class="card sec-card"><h2>Top intents</h2>${d.intents.length ? html`<div class="meterlist">${d.intents.map((x) => html`<div class="meterrow"><span>${x.intent}</span><div class="meter"><i style="width:${Math.round((x.n / Math.max(1, ...d.intents.map((y) => y.n))) * 100)}%"></i></div><b>${fmtNum(x.n)}</b></div>`)}</div>` : html`<p class="muted">No chat questions yet.</p>`}</div>
      <div class="card sec-card"><h2>How training works</h2><ul class="checks"><li class="ok">${icon('check', 16)}<span><b>Catalogue + knowledge</b> answers are counted as covered.</span></li><li class="ok">${icon('check', 16)}<span>Questions below are answered by AI, Wikipedia or DuckDuckGo — add a short glossary or guide entry for each one.</span></li><li class="ok">${icon('check', 16)}<span>Use <b>Copy list</b> to export the questions and hand them to whoever maintains the dataset.</span></li></ul><a class="btn ghost sm" href="/admin/chatbot-logs">${icon('chat', 15)} Open conversation logs</a></div>
    </div>
    ${d.items.length ? html`<div class="card sec-card"><div class="sec-head"><h2>Training alerts</h2><button class="btn sm ghost" data-action="copy-training">${icon('upload', 15)} Copy list</button></div>
      <div class="tablewrap"><table class="table training-table"><thead><tr><th>Question</th><th>Intent</th><th>Source</th><th>Asked</th><th class="hide-sm">Last</th><th></th></tr></thead><tbody>${d.items.map((x) => html`<tr data-q="${x.question}"><td class="wrap-cell"><b>${x.question}</b><div class="muted small">by ${x.last_user} · ${plural(x.sessions, 'session')}</div></td><td><span class="tag ${x.intent === 'unknown' ? 'bad' : 'info'}">${x.intent}</span></td><td><span class="tag ${srcTag(x.source)}">${x.source}</span></td><td><b>${x.n}×</b><div class="muted small">${x.severity === 'high' ? 'no answer' : 'outside dataset'}</div></td><td class="hide-sm muted small nowrap">${ago(x.last_at)}</td><td><a class="btn xs ghost" href="/compare?find=${encodeURIComponent(x.question)}" aria-label="Try this question as a search">${icon('search', 14)}</a></td></tr>`)}</tbody></table></div></div>` : html`<div class="card">${emptyState('shield', 'No training alerts', d.total ? 'Every question was answered from the SmartCompare dataset. Nice work!' : 'Ask the chatbot a few questions and uncovered topics will appear here.')}</div>`}`);
}
actions['copy-training'] = async () => {
  const rows = $$('.training-table tbody tr').map((tr) => tr.dataset.q).filter(Boolean);
  if (!rows.length) return toast('There is nothing to copy.', 'err');
  const text = rows.join('\n');
  try { await navigator.clipboard.writeText(text); toast(`Copied ${rows.length} question${rows.length === 1 ? '' : 's'} for training.`); }
  catch { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast(`Copied ${rows.length} questions.`); } catch { toast('Clipboard access is blocked in this browser.', 'err'); } ta.remove(); }
};

// ───────── products
export async function products(ctx) {
  ctx.title = 'Admin · Products';
  const d = await get(`/admin/products${ctx.query.q ? `?q=${encodeURIComponent(ctx.query.q)}` : ''}`);
  return adm('Products', `${d.items.length} products`, html`
    <form class="row gap" data-form="admin-psearch"><input name="q" placeholder="Search products…" value="${ctx.query.q || ''}" aria-label="Search products"><button class="btn ghost">${icon('search', 16)}</button></form>
    <div class="card"><div class="tablewrap"><table class="table"><thead><tr><th>Product</th><th>Category</th><th>Best price</th><th>Views</th><th>Status</th><th></th></tr></thead><tbody>${d.items.map((p) => html`<tr class="${p.is_active ? '' : 'dim'}"><td><div class="row gap center-y"><div class="thumbs one sm">${img(p.image, p.name)}</div><div><a href="/product/${p.id}"><b>${p.name}</b></a><div class="muted small">${p.brand}</div></div></div></td><td>${p.category_name}</td><td>${pkr(p.lowest_pkr)}<div class="muted small">${p.store_count} stores</div></td><td>${fmtNum(p.views)}</td><td>${statusTag(p.is_active ? 'active' : 'pending')}</td>
      <td class="nowrap"><button class="btn xs ghost" data-action="p-edit" data-id="${p.id}" aria-label="Edit">${icon('edit', 14)}</button> <button class="btn xs ghost" data-action="p-toggle" data-id="${p.id}" aria-label="${p.is_active ? 'Deactivate' : 'Restore'}">${icon(p.is_active ? 'eye' : 'refresh', 14)}</button> <button class="btn xs ghost danger-t" data-action="p-del" data-id="${p.id}" data-name="${p.name}" aria-label="Delete">${icon('trash', 14)}</button></td></tr>`)}</tbody></table></div></div>`,
    html`<button class="btn primary" data-action="p-new">${icon('plus', 16)} Add product</button>`);
}
forms['admin-psearch'] = (f) => { const q = new FormData(f).get('q').trim(); go(`/admin/products${q ? `?q=${encodeURIComponent(q)}` : ''}`); };

const srcRow = (s = {}) => html`<div class="src-row"><input data-f="platform" placeholder="Store (e.g. Daraz)" value="${s.platform || ''}" required><input data-f="price" type="number" min="1" step="any" placeholder="Price" value="${s.price || ''}" required><input data-f="original_price" type="number" min="0" step="any" placeholder="Original" value="${s.original_price || ''}"><input data-f="shipping" placeholder="Shipping" value="${s.shipping || 'Free'}"><input data-f="delivery_days" placeholder="Delivery" value="${s.delivery_days || '3-5 days'}"><input data-f="rating" type="number" min="0" max="5" step="0.1" placeholder="Rating" value="${s.rating ?? 4.5}"><input data-f="url" type="url" placeholder="Store URL (optional)" value="${s.url || ''}"><button type="button" class="icon-btn" data-action="src-del" aria-label="Remove store">${icon('x', 15)}</button></div>`;
async function productForm(id) {
  const [cats, cur] = await Promise.all([get('/admin/categories'), id ? get(`/admin/products/${id}`) : Promise.resolve({ product: null })]);
  const p = cur.product || { sources: [{}], specs: [], rating: 4.5, review_count: 0, badge_color: '#0a9168' };
  openModal({ title: id ? 'Edit product' : 'Add product', wide: true, body: html`<form class="form" data-form="admin-product" data-id="${id || ''}">
    <div class="row gap wrap"><label class="grow">Name<input name="name" required maxlength="200" value="${p.name || ''}"></label><label class="grow">Brand<input name="brand" maxlength="80" value="${p.brand || ''}"></label></div>
    <div class="row gap wrap"><label class="grow">Category<select name="category_id" required>${cats.items.map((c) => html`<option value="${c.id}" ${p.category_id === c.id ? raw('selected') : ''}>${c.icon} ${c.name}</option>`)}</select></label><label class="grow">Image URL<input name="image" type="url" placeholder="https://…" value="${p.image || ''}"></label></div>
    <label>Description<textarea name="description" rows="3" maxlength="1500">${p.description || ''}</textarea></label>
    <div class="row gap wrap"><label class="grow">Rating (0-5)<input name="rating" type="number" min="0" max="5" step="0.1" value="${p.rating}"></label><label class="grow">Reviews<input name="review_count" type="number" min="0" value="${p.review_count}"></label><label class="grow">Badge<input name="badge" maxlength="40" value="${p.badge || ''}" placeholder="Best Seller"></label><label>Badge colour<input name="badge_color" type="color" value="${p.badge_color || '#0a9168'}"></label></div>
    <label>Specifications <small class="muted">(one per line, “Key: Value”)</small><textarea name="specs" rows="5" placeholder="Display: 6.1&quot; OLED&#10;RAM: 8 GB">${(p.specs || []).map((s) => `${s.k}: ${s.v}`).join('\n')}</textarea></label>
    <div><div class="row between center-y"><b>Stores &amp; prices</b><button type="button" class="btn xs ghost" data-action="src-add">${icon('plus', 14)} Add store</button></div><div class="muted small">Store · price · original · shipping · delivery · rating · URL</div><div id="src-rows" class="stack-s">${(p.sources.length ? p.sources : [{}]).map(srcRow)}</div></div>
    <div class="row end gap"><button type="button" class="btn ghost" data-modal-close>Cancel</button><button class="btn primary">${id ? 'Save changes' : 'Create product'}</button></div></form>`.s });
}
actions['p-new'] = () => productForm();
actions['p-edit'] = (el) => productForm(el.dataset.id).catch((e) => toast(e.message, 'err'));
actions['src-add'] = () => $('#src-rows').insertAdjacentHTML('beforeend', srcRow().s);
actions['src-del'] = (el) => { if ($$('.src-row').length > 1) el.closest('.src-row').remove(); else toast('A product needs at least one store.', 'err'); };
forms['admin-product'] = async (f) => {
  const d = Object.fromEntries(new FormData(f));
  d.sources = $$('.src-row', f).map((r) => Object.fromEntries($$('[data-f]', r).map((i) => [i.dataset.f, i.value])));
  if (await tryDo(() => (f.dataset.id ? put(`/admin/products/${f.dataset.id}`, d) : post('/admin/products', d)), f.dataset.id ? 'Product updated' : 'Product created')) { closeModal(); reload(); }
};
actions['p-toggle'] = async (el) => { if (await tryDo(() => post(`/admin/products/${el.dataset.id}/toggle`))) reload(); };
actions['p-del'] = async (el) => { if (!(await confirmDialog(`Permanently delete “${el.dataset.name}”? This also removes it from users’ favourites and alerts.`))) return; if (await tryDo(() => del(`/admin/products/${el.dataset.id}`), 'Product deleted')) reload(); };

// ───────── categories
export async function categories(ctx) {
  ctx.title = 'Admin · Categories';
  const d = await get('/admin/categories');
  return adm('Categories', `${d.items.length} categories`, html`<div class="card"><div class="tablewrap"><table class="table"><thead><tr><th>Category</th><th>Slug</th><th>Products</th><th>Scraped</th><th class="hide-sm">Brands</th><th class="hide-sm">Avg price</th><th>Status</th><th></th></tr></thead><tbody>${d.items.map((c) => html`<tr class="${c.is_active ? '' : 'dim'}"><td><span class="cat-ic sm">${c.icon}</span> <b>${c.name}</b><div class="muted small">${c.description}</div></td><td>${c.slug}</td><td>${c.count}</td><td>${fmtNum(c.scraped || 0)}</td><td class="hide-sm">${(c.brands || []).length ? c.brands.slice(0, 3).join(', ') : html`<span class="muted">—</span>`}</td><td class="hide-sm">${priceTxt(c.avg_price_pkr)}</td><td>${statusTag(c.is_active ? 'active' : 'pending')}</td><td class="nowrap"><button class="btn xs ghost" data-action="c-edit" data-c='${JSON.stringify({ id: c.id, name: c.name, icon: c.icon, description: c.description })}' aria-label="Edit">${icon('edit', 14)}</button> <button class="btn xs ghost" data-action="c-toggle" data-id="${c.id}" aria-label="Toggle">${icon(c.is_active ? 'eye' : 'refresh', 14)}</button> <button class="btn xs ghost danger-t" data-action="c-del" data-id="${c.id}" aria-label="Delete">${icon('trash', 14)}</button></td></tr>`)}</tbody></table></div></div>`, html`<button class="btn primary" data-action="c-edit">${icon('plus', 16)} Add category</button>`);
}
actions['c-edit'] = (el) => {
  const c = el.dataset.c ? JSON.parse(el.dataset.c) : { name: '', icon: '📦', description: '' };
  openModal({ title: c.id ? 'Edit category' : 'Add category', body: html`<form class="form" data-form="admin-cat" data-id="${c.id || ''}"><div class="row gap"><label class="grow">Name<input name="name" required maxlength="60" value="${c.name}"></label><label>Icon<input name="icon" maxlength="8" value="${c.icon}" style="width:80px"></label></div><label>Description<input name="description" maxlength="200" value="${c.description}"></label><div class="row end gap"><button class="btn primary">Save</button></div></form>`.s });
};
forms['admin-cat'] = async (f) => { const d = Object.fromEntries(new FormData(f)); if (f.dataset.id) d.id = Number(f.dataset.id); if (await tryDo(() => post('/admin/categories', d), 'Category saved')) { closeModal(); reload(); } };
actions['c-toggle'] = async (el) => { if (await tryDo(() => post(`/admin/categories/${el.dataset.id}/toggle`))) reload(); };
actions['c-del'] = async (el) => { if (!(await confirmDialog('Delete this category?'))) return; if (await tryDo(() => del(`/admin/categories/${el.dataset.id}`), 'Category deleted')) reload(); };

// ───────── users
export async function users(ctx) {
  ctx.title = 'Admin · Users';
  const d = await get('/admin/users');
  return adm('Users', `${d.items.length} registered`, html`<div class="card"><div class="tablewrap"><table class="table"><thead><tr><th>User</th><th>Role</th><th>Plan</th><th>Joined</th><th>Status</th><th></th></tr></thead><tbody>${d.items.map((u) => html`<tr class="${u.is_active ? '' : 'dim'}"><td><b>${u.name}</b>${u.id === S.user.id && html` <span class="tag info">you</span>`}<div class="muted small">${u.email}</div></td>
    <td><select data-action-change="u-role" data-id="${u.id}" aria-label="Role" ${u.id === S.user.id ? raw('disabled') : ''}>${['user', 'admin'].map((r) => html`<option ${u.role === r ? raw('selected') : ''}>${r}</option>`)}</select></td>
    <td><select data-action-change="u-plan" data-id="${u.id}" aria-label="Plan">${['free', 'basic', 'premium'].map((r) => html`<option ${u.plan === r ? raw('selected') : ''}>${r}</option>`)}</select></td><td>${dateStr(u.created_at)}</td><td>${statusTag(u.is_active ? 'active' : 'failed')}</td>
    <td class="nowrap">${u.id !== S.user.id && html`<button class="btn xs ghost" data-action="u-toggle" data-id="${u.id}" data-on="${String(u.is_active)}">${u.is_active ? 'Disable' : 'Enable'}</button> <button class="btn xs ghost danger-t" data-action="u-del" data-id="${u.id}" data-name="${u.name}" aria-label="Delete">${icon('trash', 14)}</button>`}</td></tr>`)}</tbody></table></div></div>`);
}
document.addEventListener('change', async (e) => {
  const t = e.target.closest('[data-action-change]'); if (!t) return;
  const k = t.dataset.actionChange === 'u-role' ? 'role' : 'plan';
  if (await tryDo(() => patch(`/admin/users/${t.dataset.id}`, { [k]: t.value }), 'User updated')) return; reload();
});
actions['u-toggle'] = async (el) => { if (await tryDo(() => patch(`/admin/users/${el.dataset.id}`, { is_active: el.dataset.on !== 'true' }), 'User updated')) reload(); };
actions['u-del'] = async (el) => { if (!(await confirmDialog(`Delete ${el.dataset.name} and all their data?`))) return; if (await tryDo(() => del(`/admin/users/${el.dataset.id}`), 'User deleted')) reload(); };

// ───────── messages
export async function messages(ctx) {
  ctx.title = 'Admin · Messages';
  const d = await get('/admin/messages');
  return adm('Messages', `${d.items.filter((m) => m.status === 'unread').length} unread of ${d.items.length}`, d.items.length ? html`<div class="stack">${d.items.map((m) => html`<details class="card msg ${m.status === 'unread' ? 'unread' : ''}" ${m.status === 'unread' ? raw('data-unread="1"') : ''}><summary data-action="m-open" data-id="${m.id}" data-status="${m.status}"><span><b>${m.subject}</b> <span class="muted">· ${m.name}</span></span><span class="row gap center-y">${statusTag(m.status)}<span class="muted small">${ago(m.created_at)}</span></span></summary><p>${m.message}</p><div class="muted small">${m.email}</div><div class="row gap gap-t"><a class="btn sm primary" href="mailto:${m.email}?subject=Re: ${encodeURIComponent(m.subject)}" data-action="m-replied" data-id="${m.id}">${icon('mail', 15)} Reply</a><button class="btn sm ghost" data-action="m-set" data-id="${m.id}" data-s="${m.status === 'unread' ? 'read' : 'unread'}">Mark ${m.status === 'unread' ? 'read' : 'unread'}</button><button class="btn sm ghost danger-t" data-action="m-del" data-id="${m.id}">${icon('trash', 15)} Delete</button></div></details>`)}</div>` : html`<div class="card">${emptyState('mail', 'No messages', 'Contact-form messages will appear here.')}</div>`);
}
actions['m-open'] = (el) => { if (el.dataset.status === 'unread') { patch(`/admin/messages/${el.dataset.id}`, { status: 'read' }).catch(() => {}); el.dataset.status = 'read'; el.closest('details').classList.remove('unread'); } };
actions['m-replied'] = (el) => { patch(`/admin/messages/${el.dataset.id}`, { status: 'replied' }).catch(() => {}); };
actions['m-set'] = async (el) => { if (await tryDo(() => patch(`/admin/messages/${el.dataset.id}`, { status: el.dataset.s }))) reload(); };
actions['m-del'] = async (el) => { if (!(await confirmDialog('Delete this message?'))) return; if (await tryDo(() => del(`/admin/messages/${el.dataset.id}`), 'Message deleted')) reload(); };

// ───────── payments
export async function payments(ctx) {
  ctx.title = 'Admin · Payments';
  const d = await get('/admin/payments');
  return adm('Payments', `Total collected (sandbox): ${pkr(d.total)}`, d.items.length ? html`<div class="card"><div class="tablewrap"><table class="table"><thead><tr><th>Date</th><th>User</th><th>Reference</th><th>Method</th><th>Amount</th><th>Status</th><th></th></tr></thead><tbody>${d.items.map((p) => html`<tr><td>${dateStr(p.created_at)}</td><td>${p.user_name}</td><td>${p.reference}</td><td>${p.method}</td><td>${pkr(p.amount)}</td><td>${statusTag(p.status)}</td><td>${p.status === 'completed' && html`<button class="btn xs ghost" data-action="pay-refund" data-id="${p.id}">Refund</button>`}</td></tr>`)}</tbody></table></div></div>` : html`<div class="card">${emptyState('card', 'No payments yet', 'Subscriptions bought on the Pricing page appear here.')}</div>`);
}
actions['pay-refund'] = async (el) => { if (!(await confirmDialog('Mark this payment as refunded?', { danger: false, ok: 'Refund' }))) return; if (await tryDo(() => post(`/admin/payments/${el.dataset.id}/refund`), 'Payment refunded')) reload(); };

// ───────── chatbot logs (page that was missing in the PHP version)
export async function chatLogs(ctx) {
  ctx.title = 'Admin · Chatbot logs';
  const d = await get('/admin/chat-logs');
  return adm('Chatbot logs', `${d.sessions.length} conversations · ${d.total} messages`, d.sessions.length ? html`<div class="stack">${d.sessions.map((s) => html`<details class="card"><summary><span><b>${s.user}</b> <span class="muted small">· ${s.session_id.slice(0, 14)}</span></span><span class="muted small">${s.messages.length} msgs · ${ago(s.last_at)}</span></summary><div class="chatlog">${s.messages.map((m) => html`<div class="cl ${m.role}"><span class="tag ${m.role === 'bot' ? 'ok' : 'info'}">${m.role === 'bot' ? `bot · ${m.intent} · ${m.source}` : 'user'}</span><p>${m.text}</p></div>`)}</div></details>`)}</div>` : html`<div class="card">${emptyState('chat', 'No conversations yet', 'Open the chatbot (bottom-right) and say hello.')}</div>`, d.total ? html`<button class="btn ghost danger-t" data-action="chat-clear">${icon('trash', 16)} Clear logs</button>` : '');
}
actions['chat-clear'] = async () => { if (!(await confirmDialog('Delete all chatbot logs?'))) return; if (await tryDo(() => del('/admin/chat-logs'), 'Logs cleared')) reload(); };
void put;

// ───────── API keys (stored encrypted in the database)
const SRC = { admin: ['Saved here', 'ok'], env: ['Vercel environment', 'info'], file: ['config file', 'warn'], none: ['Not set', ''] };
const TESTABLE = new Set(['ai', 'amazon', 'ebay', 'etsy', 'shopify']);
const srcTag = (i) => (i.source === 'none' && !i.secret ? ['Default', ''] : SRC[i.source]);
const field = (i) => html`<div class="apikey"><label>${i.label} <span class="tag ${srcTag(i)[1]}">${srcTag(i)[0]}</span>
  ${i.options
    ? html`<select name="${i.name}" data-orig="${i.value || i.options[0]}" data-src="${i.source}">${i.options.map((o) => html`<option ${o === (i.value || i.options[0]) ? raw('selected') : ''}>${o}</option>`)}</select>`
    : html`<input name="${i.name}" type="${i.secret ? 'password' : 'text'}" autocomplete="off" spellcheck="false" placeholder="${i.secret ? (i.set ? `${i.masked}  (empty = keep)` : 'Paste the key here') : (i.placeholder || '')}" value="${i.secret ? '' : i.value}" data-orig="${i.secret ? '' : i.value}" data-src="${i.source}">`}
  ${i.help && html`<small class="muted">${i.help}</small>`}</label>${i.source === 'admin' && html`<button type="button" class="btn xs ghost danger-t" data-action="setting-remove" data-name="${i.name}" title="Remove the saved value">Remove</button>`}</div>`;

export async function apiKeys(ctx) {
  ctx.title = 'Admin · API keys';
  const d = await get('/admin/settings');
  const on = (id) => d.stores.find((s) => s.id === id)?.configured;
  return adm('API keys', 'Add your keys here. They are saved encrypted in your database, so nothing has to be written in GitHub.', html`
    <div class="alert ok">${icon('shield', 18)}<div>Order of priority: <b>this page</b> → Vercel environment variables → <code>config/api-keys.js</code>. An empty box keeps the current value. Saved secrets are never shown again (only the last 4 characters). Changing <code>AUTH_SECRET</code> later makes saved keys unreadable, so enter them again.</div></div>
    <div class="grid kpis">${kpi('chat', 'AI chatbot', d.ai.active ? d.ai.active : 'Off', d.ai.active ? (d.ai.vision ? 'chat + photo search' : 'chat only') : 'add a Gemini key (free)')}${kpi('box', 'Amazon', on('amazon') ? 'On' : 'No key')}${kpi('tag', 'eBay', on('ebay') ? 'On' : 'No key')}${kpi('heart', 'Etsy', on('etsy') ? 'On' : 'No key')}</div>
    ${d.groups.map((g) => html`<form class="card sec-card form" data-form="settings-group">
      <div class="row between center-y wrap gap"><div><h2>${g.title}</h2>${g.help && html`<p class="muted small">${g.help}</p>`}</div>${TESTABLE.has(g.id) && html`<button type="button" class="btn sm ghost" data-action="setting-test" data-target="${g.id}">${icon('zap', 15)} Test connection</button>`}</div>
      <div class="apikeys">${d.items.filter((i) => i.group === g.id).map(field)}</div>
      <div class="test-result small" data-result="${g.id}" aria-live="polite"></div>
      <div class="row end"><button class="btn primary">Save ${g.title.split(' (')[0]}</button></div></form>`)}`);
}
forms['settings-group'] = async (f) => {
  const values = {};
  for (const el of f.querySelectorAll('[name]')) {
    const v = el.value.trim(), orig = el.dataset.orig || '';
    if (el.tagName === 'SELECT') { if (v !== orig) values[el.name] = v; }
    else if (el.type === 'password') { if (v) values[el.name] = v; }
    else if (v !== orig) { if (v) values[el.name] = v; else if (el.dataset.src === 'admin') values[el.name] = '__delete__'; }
  }
  if (!Object.keys(values).length) return toast('Nothing changed.', 'err');
  const r = await post('/admin/settings', { values });
  toast(r.changed ? `Saved ${r.changed} setting${r.changed > 1 ? 's' : ''}` : 'Nothing was saved (check the values).', r.changed ? 'ok' : 'err');
  go('/admin/api-keys', { replace: true });
};
actions['setting-remove'] = async (el) => { if (!(await confirmDialog('Remove this saved value?'))) return; if (await tryDo(() => post('/admin/settings', { values: { [el.dataset.name]: '__delete__' } }), 'Removed')) reload(); };
actions['setting-test'] = async (el) => {
  const box = $(`[data-result="${el.dataset.target}"]`); el.disabled = true; box.className = 'test-result small muted'; box.textContent = 'Testing…';
  try { const r = await post('/admin/settings/test', { target: el.dataset.target }); box.className = `test-result small ${r.ok ? 'ok' : 'bad'}`; box.textContent = `${r.ok ? '✓' : '✗'} ${r.message}`; }
  catch (e) { box.className = 'test-result small bad'; box.textContent = `✗ ${e.message}`; }
  el.disabled = false;
};

// ───────── database status, backup, sample data
export async function database(ctx) {
  ctx.title = 'Admin · Database';
  const d = await get('/admin/system'), db = d.database;
  return adm('Database', 'Where your data lives, and whether everything is set up correctly.', html`
    <div class="grid kpis">${kpi('db', 'Engine', db.mode === 'postgres' ? 'PostgreSQL' : db.mode === 'sqlite' ? 'SQLite file' : 'Memory (demo)', db.persistent ? 'saved permanently' : 'lost on restart')}${kpi('grid', 'Tables', db.tables.length, `schema v${db.schema_version}`)}${kpi('box', 'Rows', db.total_rows.toLocaleString('en-US'))}${kpi('zap', 'Runtime', d.runtime.vercel ? 'Vercel' : 'Local', d.runtime.node)}</div>
    <div class="card sec-card"><h2>Setup checklist</h2><ul class="checks">${d.checks.map((c) => html`<li class="${c.ok ? 'ok' : 'bad'}">${icon(c.ok ? 'check' : 'alert', 16)}<span>${c.text}</span></li>`)}</ul></div>
    <div class="card sec-card"><div class="row between center-y wrap gap"><h2>Tables</h2><div class="row gap wrap"><button class="btn sm ghost" data-action="db-export">${icon('upload', 15)} Download backup (JSON)</button><button class="btn sm ghost" data-action="db-demo">${icon('plus', 15)} Load sample products</button></div></div>
      <div class="tablewrap"><table class="table"><thead><tr><th>Table</th><th>Rows</th><th>Holds</th></tr></thead><tbody>${db.tables.map((t) => html`<tr><td><b>${t.name}</b></td><td>${t.rows.toLocaleString('en-US')}</td><td class="muted">${t.comment}</td></tr>`)}</tbody></table></div></div>
    <div class="card sec-card prose"><h2>How it is stored</h2><p>All data is kept in real relational tables with primary keys, foreign keys (deleting a user removes their favourites, alerts and comparisons automatically), unique rules (one account per email, one favourite per product) and indexes. The same structure runs on PostgreSQL (Vercel / Neon) and on a local SQLite file. API keys are encrypted before they are stored, and passwords are hashed with scrypt.</p><p class="muted">The SQL of every table is in <code>database/schema.sql</code>, with a diagram in <code>docs/DATABASE.md</code>.</p></div>`);
}
actions['db-export'] = async () => {
  const data = await get('/admin/export');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); a.download = `smartcompare-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Backup downloaded');
};
actions['db-demo'] = async () => { if (!(await confirmDialog('Add the 12 sample products (phones, laptops, headphones…) to the catalogue? You can delete them later.', { danger: false, ok: 'Load samples' }))) return; const r = await post('/admin/demo-products'); toast(r.added ? `${r.added} sample products added` : 'Sample products are already loaded'); reload(); };
