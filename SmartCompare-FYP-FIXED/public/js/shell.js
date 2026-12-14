// Top bar (nav, device switcher, theme toggle, user menu), footer, theme/device state
import { $, $$, html, icon, S, actions, forms, initials, debounce, toast } from './core.js';
import { get, post } from './api.js';
import { go, currentPath } from './router.js';

const LS = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* blocked */ } } };

// ── theme ──
export const theme = () => document.documentElement.dataset.theme || 'light';
export function setTheme(t, persist = true) {
  document.documentElement.dataset.theme = t;
  $('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0a1310' : '#0a9168');
  if (persist) LS.set('sc.theme', t);
}
// ── device preview (mobile / tablet / desktop / auto) ──
export const DEVICES = { auto: ['Auto', 'Fits your window', 'auto'], mobile: ['Mobile', '390 px', 'phone'], tablet: ['Tablet', '820 px', 'tablet'], desktop: ['Desktop', 'Full width', 'desktop'] };
export const device = () => $('#frame')?.dataset.device || 'auto';
export function setDevice(d) {
  if (!DEVICES[d]) d = 'auto';
  $('#frame').dataset.device = d; document.documentElement.dataset.boot = d; LS.set('sc.device', d);
}

export function renderTopbar() {
  const p = currentPath(), u = S.user, dev = device();
  const link = (href, label) => html`<a href="${href}" class="${p === href || (href !== '/' && p.startsWith(href)) ? 'active' : ''}">${label}</a>`;
  const links = [['/', 'Home'], ['/products', 'Products'], ['/compare', 'Compare'], ['/pricing', 'Pricing'], ['/about', 'About'], ['/contact', 'Contact']];
  $('#topbar').innerHTML = html`<div class="nav">
    <a class="logo" href="/" aria-label="SmartCompare home"><svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="url(#lgrad)"/><defs><linearGradient id="lgrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0fb383"/><stop offset="1" stop-color="#f59e0b"/></linearGradient></defs><path d="M9 21l5-10 4 7 2-4 3 7" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Smart<b>Compare</b></span></a>
    <nav class="nav-links" aria-label="Main">${links.map(([h, l]) => link(h, l))}</nav>
    <form class="nav-search" data-form="nav-search" role="search"><input name="q" placeholder="Search products…" autocomplete="off" aria-label="Search products"><button aria-label="Search">${icon('search', 17)}</button><div class="suggest" id="suggest" hidden></div></form>
    <div class="nav-actions">
      <a class="icon-btn" href="/compare" title="Compare" aria-label="Compare products">${icon('scale', 19)}${S.tray.length > 0 && html`<i class="count">${S.tray.length}</i>`}</a>
      <div class="menu-wrap"><button class="icon-btn" data-action="menu" data-menu="menu-device" aria-haspopup="menu" aria-label="Screen size: ${DEVICES[dev][0]}" title="Screen size: ${DEVICES[dev][0]}">${icon(DEVICES[dev][2], 19)}</button>
        <div class="menu" id="menu-device" role="menu"><div class="menu-title">Preview screen size</div>${Object.entries(DEVICES).map(([k, [n, s, ic]]) => html`<button role="menuitemradio" aria-checked="${String(k === dev)}" class="${k === dev ? 'sel' : ''}" data-action="device" data-d="${k}">${icon(ic, 18)}<span>${n}<small>${s}</small></span>${k === dev && icon('check', 16)}</button>`)}</div></div>
      <button class="icon-btn" data-action="theme" aria-label="Switch to ${theme() === 'dark' ? 'light' : 'dark'} mode" title="${theme() === 'dark' ? 'Light' : 'Dark'} mode">${icon(theme() === 'dark' ? 'sun' : 'moon', 19)}</button>
      ${u ? html`<a class="icon-btn" href="/dashboard/notifications" title="Notifications" aria-label="Notifications">${icon('bell', 19)}${S.unread > 0 && html`<i class="count">${S.unread}</i>`}</a>
        <div class="menu-wrap"><button class="avatar" data-action="menu" data-menu="menu-user" aria-haspopup="menu" aria-label="Account menu">${initials(u.name)}</button>
          <div class="menu right" id="menu-user" role="menu"><div class="menu-title">${u.name}<small>${u.email}</small></div>
            <a href="/dashboard" role="menuitem">${icon('grid', 17)} Dashboard</a><a href="/dashboard/favorites" role="menuitem">${icon('heart', 17)} Favourites</a><a href="/dashboard/settings" role="menuitem">${icon('gear', 17)} Settings</a>
            ${u.role === 'admin' && html`<a href="/admin" role="menuitem">${icon('shield', 17)} Admin panel</a>`}<button role="menuitem" data-action="logout">${icon('logout', 17)} Log out</button></div></div>`
      : html`<a class="btn sm ghost hide-xs" href="/login">Log in</a><a class="btn sm primary hide-xs" href="/signup">Sign up</a>`}
      <button class="icon-btn only-narrow" data-action="drawer" aria-label="Open menu" aria-expanded="false">${icon('menu', 21)}</button>
    </div></div>
    <div class="drawer" id="drawer"><form class="nav-search" data-form="nav-search" role="search"><input name="q" placeholder="Search products…" aria-label="Search products"><button aria-label="Search">${icon('search', 17)}</button></form>
      ${links.map(([h, l]) => link(h, l))}${u ? html`<a href="/dashboard">Dashboard</a><button class="linklike" data-action="logout">Log out</button>` : html`<div class="row gap"><a class="btn primary grow" href="/signup">Sign up</a><a class="btn ghost grow" href="/login">Log in</a></div>`}</div>`.s;
}

export function renderFooter() {
  $('#footer').innerHTML = html`<div class="wrap foot">
    <div class="foot-brand"><a class="logo" href="/"><svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#0a9168"/><path d="M9 21l5-10 4 7 2-4 3 7" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Smart<b>Compare</b></span></a>
      <p class="muted">Compare prices across Amazon, eBay, Etsy, Shopify and local stores. Find the best deal in seconds.</p>
      <div class="row gap wrap">${['Amazon', 'eBay', 'Etsy', 'Shopify'].map((s) => html`<span class="tag info">${s}</span>`)}</div></div>
    <div><h4>Explore</h4><a href="/products">Products</a><a href="/compare">Compare</a><a href="/pricing">Pricing</a></div>
    <div><h4>Company</h4><a href="/about">About</a><a href="/contact">Contact</a></div>
    <div><h4>Account</h4>${S.user ? html`<a href="/dashboard">Dashboard</a><a href="/dashboard/favorites">Favourites</a><a href="/dashboard/tracking">Price alerts</a>` : html`<a href="/login">Log in</a><a href="/signup">Sign up</a>`}</div>
  </div><div class="wrap foot-bottom"><span>© ${new Date().getFullYear()} SmartCompare · BSCS Final Year Project</span><span class="muted">Prices are informational; always confirm on the store.</span></div>`.s;
}

const closeMenus = () => { $$('.menu.open').forEach((m) => m.classList.remove('open')); $('#suggest')?.setAttribute('hidden', ''); };
export function refreshChrome() { renderTopbar(); renderFooter(); }

export function initShell() {
  setTheme(LS.get('sc.theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'), false);
  setDevice(LS.get('sc.device') || 'auto');
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', (e) => { if (!LS.get('sc.theme')) { setTheme(e.matches ? 'dark' : 'light', false); renderTopbar(); } });

  actions.menu = (el) => { const m = $('#' + el.dataset.menu); const was = m.classList.contains('open'); closeMenus(); if (!was) m.classList.add('open'); };
  actions.device = (el) => { setDevice(el.dataset.d); closeMenus(); renderTopbar(); toast(`Screen size: ${DEVICES[el.dataset.d][0]}`); };
  actions.theme = () => { setTheme(theme() === 'dark' ? 'light' : 'dark'); renderTopbar(); };
  actions.drawer = (el) => { const d = $('#drawer'); const open = d.classList.toggle('open'); el.setAttribute('aria-expanded', open); };
  actions.logout = async () => { try { await post('/auth/logout'); } catch { /* ignore */ } S.user = null; S.favs = new Set(); S.unread = 0; refreshChrome(); toast('You have been logged out.'); go('/'); };
  actions.reload = () => go(location.pathname + location.search, { replace: true });
  forms['nav-search'] = (f) => { const q = new FormData(f).get('q').trim(); closeMenus(); $('#drawer')?.classList.remove('open'); go(q ? `/products?q=${encodeURIComponent(q)}` : '/products'); };

  document.addEventListener('click', (e) => { if (!e.target.closest('.menu-wrap') && !e.target.closest('.nav-search')) closeMenus(); });
  document.addEventListener('tray', renderTopbar);

  // live search suggestions
  const suggest = debounce(async (input) => {
    const box = $('#suggest'); const q = input.value.trim();
    if (q.length < 2) return box.setAttribute('hidden', '');
    try {
      const { items } = await get(`/suggest?q=${encodeURIComponent(q)}`);
      box.innerHTML = items.length ? html`${items.map((i) => html`<a href="/product/${i.id}">${icon('search', 15)}<span>${i.name}</span></a>`)}`.s : '<div class="muted small pad">No matches — press Enter to search live stores</div>';
      box.removeAttribute('hidden');
    } catch { box.setAttribute('hidden', ''); }
  }, 220);
  document.addEventListener('input', (e) => { if (e.target.matches('.nav-search input') && e.target.closest('.topbar-search, #topbar > .nav')) suggest(e.target); });
}
