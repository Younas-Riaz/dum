import { html, raw, icon, S, actions, forms, toast, confirmDialog, openModal, closeModal, pkr, ago, dateStr, fmtNum, initials, $ } from '../core.js';
import { get, post, put, del } from '../api.js';
import { go, currentPath } from '../router.js';
import { pageHead, productGrid, emptyState, kpi, barChart, statusTag, img, spinner } from '../components.js';
import { refreshSession } from '../session.js';
import { refreshChrome } from '../shell.js';
import { checkPassword } from '../validators.js';

const NAV = [['/dashboard', 'grid', 'Overview'], ['/dashboard/favorites', 'heart', 'Favourites'], ['/dashboard/comparisons', 'scale', 'Comparisons'], ['/dashboard/tracking', 'bell', 'Price alerts'], ['/dashboard/history', 'clock', 'History'], ['/dashboard/notifications', 'mail', 'Notifications'], ['/dashboard/settings', 'gear', 'Settings']];
export const layout = (nav, title, sub, body, right) => html`<section class="wrap dash"><aside class="side card" aria-label="Section menu"><div class="side-user"><span class="avatar lg">${initials(S.user?.name)}</span><div><b>${S.user?.name}</b><div class="muted small">${S.user?.plan} plan</div></div></div><nav>${nav.map(([h, ic, l]) => html`<a href="${h}" class="${currentPath() === h ? 'active' : ''}">${icon(ic, 17)}<span>${l}</span>${h.endsWith('notifications') && S.unread > 0 && html`<i class="count s">${S.unread}</i>`}</a>`)}</nav></aside><div class="dash-main">${pageHead(title, sub, right)}${body}</div></section>`;
const dash = (title, sub, body, right) => layout(NAV, title, sub, body, right);

export async function overview(ctx) {
  ctx.title = 'Dashboard';
  const d = await get('/me/dashboard');
  return dash(`Hello, ${S.user.name.split(' ')[0]} 👋`, 'Here is what is happening with your account.', html`
    <div class="grid kpis">${kpi('heart', 'Favourites', d.counts.favorites)}${kpi('bell', 'Active alerts', d.counts.tracking)}${kpi('scale', 'Saved comparisons', d.counts.comparisons)}${kpi('search', 'Searches', d.counts.searches)}</div>
    <div class="pcols"><div class="card sec-card"><h2>Your activity</h2><p class="muted small">Searches in the last 7 days</p>${barChart(d.activity)}</div>
      <div class="card sec-card"><h2>Recent searches</h2>${d.recent_searches.length ? html`<ul class="list">${d.recent_searches.map((h) => html`<li><a href="/compare?find=${encodeURIComponent(h.query)}">${icon('search', 15)} ${h.query}</a><span class="muted small">${ago(h.created_at)}</span></li>`)}</ul>` : html`<p class="muted">No searches yet — <a href="/products">browse products</a>.</p>`}</div></div>
    ${d.favorites.length > 0 && html`<div class="sec-head"><h2>Recently saved</h2><a href="/dashboard/favorites">All favourites ${icon('arrow', 15)}</a></div>${productGrid(d.favorites)}`}
    <div class="card cta-s"><div><b>${d.plan} plan</b><div class="muted">${S.user.plan === 'premium' ? 'You have every feature unlocked.' : 'Upgrade for more price alerts and saved comparisons.'}</div></div><a class="btn primary" href="/pricing">${S.user.plan === 'premium' ? 'Manage plan' : 'Upgrade'}</a></div>`);
}

export async function favorites(ctx) {
  ctx.title = 'Favourites';
  const d = await get('/favorites');
  return dash('Favourites', `${d.items.length} saved product${d.items.length === 1 ? '' : 's'}`, d.items.length ? productGrid(d.items) : html`<div class="card">${emptyState('heart', 'No favourites yet', 'Tap the heart on any product to save it here.', { href: '/products', label: 'Browse products' })}</div>`);
}

export async function comparisons(ctx) {
  ctx.title = 'Saved comparisons';
  const d = await get('/comparisons');
  return dash('Saved comparisons', d.limit ? `${d.items.length} of ${d.limit} used on your plan` : `${d.items.length} saved`, d.items.length ? html`<div class="stack">${d.items.map((c) => html`<div class="card row between center-y wrap gap"><div class="row gap center-y wrap"><div class="thumbs">${c.products.slice(0, 3).map((p) => img(p.image, p.name))}</div><div><b>${c.name}</b><div class="muted small">${c.products.map((p) => p.name).join(' vs ')}</div><div class="muted small">${dateStr(c.created_at)}</div></div></div><div class="row gap"><a class="btn sm primary" href="/compare?saved=${c.id}">Open</a><button class="btn sm ghost danger-t" data-action="cmp-del" data-id="${c.id}" aria-label="Delete">${icon('trash', 15)}</button></div></div>`)}</div>` : html`<div class="card">${emptyState('scale', 'No saved comparisons', 'Compare products, then press Save in the comparison bar.', { href: '/compare', label: 'Start comparing' })}</div>`);
}
actions['cmp-del'] = async (el) => { if (!(await confirmDialog('Delete this saved comparison?'))) return; try { await del(`/comparisons/${el.dataset.id}`); toast('Deleted'); go('/dashboard/comparisons', { replace: true }); } catch (e) { toast(e.message, 'err'); } };

export async function tracking(ctx) {
  ctx.title = 'Price alerts';
  const d = await get('/tracking');
  if (S.unread !== undefined) { await refreshSession(); refreshChrome(); }
  return dash('Price alerts', d.limit ? `${d.items.length} of ${d.limit} alerts used` : `${d.items.length} alerts (unlimited)`, d.items.length ? html`<div class="stack">${d.items.map((t) => { const pct = Math.min(100, Math.round((t.target_price / Math.max(1, t.product.lowest_pkr)) * 100)); return html`<div class="card row between center-y wrap gap"><div class="row gap center-y"><div class="thumbs one">${img(t.product.image, t.product.name)}</div><div><a href="/product/${t.product.id}"><b>${t.product.name}</b></a><div class="muted small">Now ${pkr(t.product.lowest_pkr)} · target ${pkr(t.target_price)}</div><div class="bar" title="${pct}% of the way"><i style="width:${pct}%"></i></div></div></div><div class="row gap center-y">${t.reached ? html`<span class="tag ok">Target reached!</span>` : html`<span class="tag info">Watching</span>`}<button class="btn sm ghost" data-action="track-edit" data-id="${t.product.id}" data-price="${t.product.lowest_pkr}" data-target="${t.target_price}">${icon('edit', 15)}</button><button class="btn sm ghost danger-t" data-action="track-del" data-id="${t.id}" aria-label="Remove alert">${icon('trash', 15)}</button></div></div>`; })}</div>` : html`<div class="card">${emptyState('bell', 'No price alerts', 'Open a product and press “Track price” to get notified when it drops.', { href: '/products', label: 'Find a product' })}</div>`);
}
actions['track-del'] = async (el) => { if (!(await confirmDialog('Remove this price alert?'))) return; try { await del(`/tracking/${el.dataset.id}`); toast('Alert removed'); go('/dashboard/tracking', { replace: true }); } catch (e) { toast(e.message, 'err'); } };
actions['track-edit'] = (el) => openModal({ title: 'Edit price alert', body: html`<form data-form="track-edit" data-id="${el.dataset.id}"><p class="muted">Current best price: <b>${pkr(Number(el.dataset.price))}</b></p><label>Target price (PKR)<input type="number" name="target" min="1" required value="${el.dataset.target}"></label><div class="row end gap"><button class="btn primary">Save</button></div></form>`.s });
forms['track-edit'] = async (f) => { try { await post('/tracking', { product_id: Number(f.dataset.id), target_price: Number(new FormData(f).get('target')) }); closeModal(); toast('Alert updated'); go('/dashboard/tracking', { replace: true }); } catch (e) { toast(e.message, 'err'); } };

export async function history(ctx) {
  ctx.title = 'Search history';
  const d = await get('/history');
  const KIND = { search: 'Catalogue', live: 'Live', link: 'Link' };
  return dash('Search history', `${d.items.length} recent searches`, d.items.length ? html`<div class="card"><ul class="list big">${d.items.map((h) => html`<li><div><a href="${h.kind === 'search' ? `/products?q=${encodeURIComponent(h.query)}` : `/compare?find=${encodeURIComponent(h.query)}`}">${icon('search', 15)} ${h.query}</a><div class="muted small"><span class="tag info">${KIND[h.kind] || h.kind}</span> ${h.results} result${h.results === 1 ? '' : 's'} · ${ago(h.created_at)}</div></div><button class="icon-btn" data-action="hist-del" data-id="${h.id}" aria-label="Delete">${icon('x', 16)}</button></li>`)}</ul></div>` : html`<div class="card">${emptyState('clock', 'No history', 'Your searches will appear here.', { href: '/products', label: 'Start searching' })}</div>`, d.items.length ? html`<button class="btn ghost" data-action="hist-clear">${icon('trash', 16)} Clear all</button>` : '');
}
actions['hist-del'] = async (el) => { try { await del(`/history/${el.dataset.id}`); go('/dashboard/history', { replace: true }); } catch (e) { toast(e.message, 'err'); } };
actions['hist-clear'] = async () => { if (!(await confirmDialog('Delete your entire search history?'))) return; try { await del('/history'); toast('History cleared'); go('/dashboard/history', { replace: true }); } catch (e) { toast(e.message, 'err'); } };

export async function notifications(ctx) {
  ctx.title = 'Notifications';
  const d = await get('/notifications');
  S.unread = d.unread; refreshChrome();
  const IC = { price_drop: 'trend', payment: 'card', comparison: 'scale', system: 'bell' };
  return dash('Notifications', d.unread ? `${d.unread} unread` : 'You are all caught up', d.items.length ? html`<div class="stack">${d.items.map((n) => html`<div class="card note ${n.is_read ? '' : 'unread'}"><span class="feat-ic">${icon(IC[n.type] || 'bell', 18)}</span><div class="grow"><b>${n.title}</b><div class="muted">${n.message}</div><div class="muted small">${ago(n.created_at)}${n.link && html` · <a href="${n.link}" data-action="notif-open" data-id="${n.id}">Open</a>`}</div></div>${!n.is_read && html`<button class="icon-btn" data-action="notif-read" data-id="${n.id}" aria-label="Mark as read" title="Mark as read">${icon('check', 16)}</button>`}<button class="icon-btn" data-action="notif-del" data-id="${n.id}" aria-label="Delete">${icon('trash', 16)}</button></div>`)}</div>` : html`<div class="card">${emptyState('bell', 'No notifications', 'Price alerts and account updates will show up here.')}</div>`, d.unread ? html`<button class="btn ghost" data-action="notif-all">${icon('check', 16)} Mark all as read</button>` : '');
}
const reloadNotes = () => go('/dashboard/notifications', { replace: true });
actions['notif-read'] = async (el) => { try { await post(`/notifications/${el.dataset.id}/read`); reloadNotes(); } catch (e) { toast(e.message, 'err'); } };
actions['notif-open'] = (el) => { post(`/notifications/${el.dataset.id}/read`).catch(() => {}); };
actions['notif-del'] = async (el) => { try { await del(`/notifications/${el.dataset.id}`); reloadNotes(); } catch (e) { toast(e.message, 'err'); } };
actions['notif-all'] = async () => { try { await post('/notifications/read-all'); toast('All marked as read'); reloadNotes(); } catch (e) { toast(e.message, 'err'); } };

export async function settings(ctx) {
  ctx.title = 'Settings';
  const pay = await get('/payments');
  const u = S.user;
  return dash('Settings', 'Manage your profile, password and plan.', html`
    <div class="pcols"><form class="card form sec-card" data-form="profile"><h2>Profile</h2><label>Name<input name="name" value="${u.name}" required minlength="2" maxlength="80"></label><label>Email<input value="${u.email}" disabled></label><small class="muted">Member since ${dateStr(u.created_at)}</small><button class="btn primary">Save changes</button></form>
      <form class="card form sec-card" data-form="password"><h2>Change password</h2><label>Current password<input type="password" name="current" required autocomplete="current-password"></label><label>New password<input type="password" name="next" required minlength="8" autocomplete="new-password"><small class="muted">At least 8 characters with a letter and a number</small></label><button class="btn primary">Update password</button></form></div>
    <div class="card sec-card"><div class="row between center-y wrap gap"><div><h2>Plan</h2><p class="muted">You are on the <b>${u.plan}</b> plan.</p></div><a class="btn primary" href="/pricing">${u.plan === 'free' ? 'Upgrade' : 'Change plan'}</a></div></div>
    <div class="card sec-card"><h2>Payments</h2>${pay.items.length ? html`<div class="tablewrap"><table class="table"><thead><tr><th>Date</th><th>Reference</th><th>Method</th><th>Amount</th><th>Status</th></tr></thead><tbody>${pay.items.map((p) => html`<tr><td>${dateStr(p.created_at)}</td><td>${p.reference}</td><td>${p.method}</td><td>${pkr(p.amount)}</td><td>${statusTag(p.status)}</td></tr>`)}</tbody></table></div>` : html`<p class="muted">No payments yet.</p>`}</div>`);
}
forms.profile = async (f) => { try { const r = await put('/auth/profile', { name: new FormData(f).get('name') }); S.user = { ...S.user, ...r.user }; refreshChrome(); toast('Profile updated'); } catch (e) { toast(e.message, 'err'); } };
forms.password = async (f) => { const pc = checkPassword(new FormData(f).get('next')); if (!pc.ok) return toast(pc.error, 'err'); try { const d = Object.fromEntries(new FormData(f)); await post('/auth/password', d); f.reset(); toast('Password updated'); } catch (e) { toast(e.message, 'err'); } };
void raw; void fmtNum; void $; void spinner;
