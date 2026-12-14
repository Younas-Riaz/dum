import { html, raw, icon, S, actions, forms, toast, qs, $, openModal, closeModal, pkr, dateStr } from '../core.js';
import { get, post } from '../api.js';
import { go } from '../router.js';
import { pageHead, productGrid, pagination, stars, offersTable, lineChart, scorePill, emptyState, img, scoreRing, spinner } from '../components.js';
import { liveResults } from '../live.js';
import { inTray } from '../core.js';

const SORTS = [['relevance', 'Best match'], ['popular', 'Most popular'], ['rating', 'Top rated'], ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low'], ['discount', 'Biggest discount'], ['newest', 'Newest'], ['name', 'Name A-Z']];

export async function products(ctx) {
  ctx.title = ctx.query.q ? `Search: ${ctx.query.q}` : 'Products';
  const q = ctx.query, d = await get(`/products${qs({ q: q.q, category: q.category, brand: q.brand, min: q.min, max: q.max, sort: q.sort, page: q.page, per: 12 })}`);
  const link = (over) => `/products${qs({ ...q, page: '', ...over })}`;
  const cats = S.meta?.categories || [];
  return html`<section class="wrap">
    ${pageHead(q.q ? `Results for “${q.q}”` : 'All products', `${d.total} product${d.total === 1 ? '' : 's'} found`, html`<a class="btn ghost" href="/compare${q.q ? `?find=${encodeURIComponent(q.q)}` : ''}">${icon('zap', 16)} Search live stores</a>`)}
    <div class="shop">
      <aside class="filters"><details class="card" ${window.innerWidth > 900 ? raw('open') : ''}><summary>${icon('filter', 16)} Filters</summary>
        <form data-form="prod-filter">
          ${q.q && html`<input type="hidden" name="q" value="${q.q}">`}
          <label>Category<select name="category"><option value="">All categories</option>${cats.map((c) => html`<option value="${c.slug}" ${q.category === c.slug ? raw('selected') : ''}>${c.icon} ${c.name}</option>`)}</select></label>
          <label>Brand<select name="brand"><option value="">All brands</option>${d.brands.map((b) => html`<option ${q.brand === b ? raw('selected') : ''}>${b}</option>`)}</select></label>
          <div class="row gap"><label class="grow">Min (PKR)<input type="number" name="min" min="0" value="${q.min || ''}" placeholder="0"></label><label class="grow">Max (PKR)<input type="number" name="max" min="0" value="${q.max || ''}" placeholder="Any"></label></div>
          <label>Sort by<select name="sort">${SORTS.map(([v, l]) => html`<option value="${v}" ${(q.sort || (q.q ? 'relevance' : 'popular')) === v ? raw('selected') : ''}>${l}</option>`)}</select></label>
          <div class="row gap"><button class="btn primary grow">Apply</button><a class="btn ghost" href="/products">Reset</a></div></form></details></aside>
      <div>${d.items.length
        ? html`${productGrid(d.items)}${pagination(d.page, d.pages, (n) => link({ page: n }))}`
        : html`<div class="card">${emptyState('search', !q.q && !q.category && d.total === 0 ? 'The catalogue is empty' : 'No products found', q.q ? `We couldn't find “${q.q}” in our catalogue — but the live stores might have it.` : (!q.category && !q.brand && !q.min && !q.max ? 'No products have been added yet. You can still compare live prices from Amazon, eBay, Etsy and Shopify.' : 'Try changing the filters.'))}<div class="row gap center pad-b wrap"><a class="btn primary" href="/compare${q.q ? `?find=${encodeURIComponent(q.q)}` : ''}">${icon('zap', 16)} Search Amazon, eBay, Etsy & Shopify</a>${S.user?.role === 'admin' ? html`<a class="btn ghost" href="/admin/products">Add products (admin)</a>` : html`<a class="btn ghost" href="/products">Clear filters</a>`}</div></div>`}</div>
    </div></section>`;
}

forms['prod-filter'] = (f) => { const o = Object.fromEntries(new FormData(f)); go(`/products${qs(o)}`); };

export async function productDetail(ctx) {
  const d = await get(`/products/${ctx.params.id}`);
  const p = d.product, best = p.offers[0];
  ctx.title = p.name;
  const fav = S.favs.has(p.id), tr = inTray(`c${p.id}`);
  ctx.mounts.push(() => { window.__prod = p; });
  return html`<section class="wrap">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/products">Products</a> / <a href="/products?category=${p.category_slug}">${p.category}</a> / <span>${p.name}</span></nav>
    <div class="pdetail">
      <div class="card pgal">${img(p.image, p.name)}${p.badge && html`<span class="pbadge" style="background:${p.badge_color || 'var(--primary)'}">${p.badge}</span>`}</div>
      <div class="pinfo">
        <div class="muted">${p.brand} · ${p.category}</div><h1>${p.name}</h1>
        <div class="row gap wrap center-y">${stars(p.rating)}<span class="muted">${p.review_count.toLocaleString('en-US')} reviews</span><span class="muted">· ${p.views.toLocaleString('en-US')} views</span>${!p.is_active && html`<span class="tag bad">Inactive</span>`}</div>
        <div class="bigprice"><span class="muted small">Best price</span> <b>${pkr(best.price_pkr)}</b>${best.original_price > best.price && html`<s>${pkr(best.original_price * best.price_pkr / best.price)}</s><span class="tag warn">-${best.discount_pct}%</span>`}<div class="muted small">on ${best.platform} · ${p.offers.length} stores compared</div></div>
        <p class="desc">${p.description}</p>
        <div class="row gap wrap">
          <a class="btn primary lg" href="${best.url}" target="_blank" rel="noopener noreferrer sponsored">Buy at ${best.platform} ${icon('ext', 16)}</a>
          <button class="btn lg ${tr ? 'on' : 'ghost'}" data-action="tray-toggle" data-id="${p.id}" data-name="${p.name}" aria-pressed="${String(tr)}">${icon(tr ? 'check' : 'scale', 17)} ${tr ? 'Added' : 'Compare'}</button>
          <button class="btn lg ghost fav-btn ${fav ? 'on' : ''}" data-action="fav" data-id="${p.id}" aria-pressed="${String(fav)}">${icon('heart', 17)} ${fav ? 'Saved' : 'Save'}</button>
          <button class="btn lg ghost" data-action="track-open" data-id="${p.id}" data-price="${best.price_pkr}">${icon('bell', 17)} ${d.tracking ? 'Edit alert' : 'Track price'}</button></div>
        ${d.tracking && html`<div class="alert ok small">${icon('bell', 16)}<div>Alert active: we notify you at ${pkr(d.tracking.target_price)} or lower.</div></div>`}
      </div></div>

    <div class="card sec-card"><div class="row between center-y wrap"><h2>Store prices</h2><div class="row gap center-y">${scoreRing(best.score, 54)}<span class="muted small">Smart Score of the best offer</span></div></div>${offersTable(p.offers)}</div>

    <div class="card sec-card live-card"><div class="row between center-y wrap gap"><div><h2>${icon('zap', 20)} Live prices</h2><p class="muted small">Check this product right now on Amazon, eBay, Etsy and Shopify.</p></div><button class="btn primary" data-action="live-load" data-q="${p.name}">${icon('refresh', 16)} Check live prices</button></div><div id="live-panel"></div></div>

    <div class="pcols">
      <div class="card sec-card"><h2>Price history</h2><p class="muted small">Cheapest price across all stores · last 6 months</p>${lineChart(d.history)}</div>
      <div class="card sec-card"><h2>Specifications</h2><table class="table specs"><tbody>${p.specs.map((s) => html`<tr><th>${s.k}</th><td>${s.v}</td></tr>`)}</tbody></table></div></div>

    ${d.related.length > 0 && html`<div class="sec-head"><h2>Related products</h2></div>${productGrid(d.related)}`}
  </section>`;
}

actions.fav = async (el) => {
  if (!S.user) { toast('Log in to save favourites.', 'err'); return go(`/login?next=${encodeURIComponent(location.pathname)}`); }
  try {
    const id = Number(el.dataset.id), r = await post('/favorites', { product_id: id });
    r.favorite ? S.favs.add(id) : S.favs.delete(id);
    el.classList.toggle('on', r.favorite); el.setAttribute('aria-pressed', r.favorite);
    if (el.classList.contains('fav-btn')) el.innerHTML = html`${icon('heart', 17)} ${r.favorite ? 'Saved' : 'Save'}`.s;
    toast(r.favorite ? 'Saved to favourites' : 'Removed from favourites');
    if (location.pathname === '/dashboard/favorites' && !r.favorite) go('/dashboard/favorites', { replace: true });
  } catch (e) { toast(e.message, 'err'); }
};

actions['live-load'] = async (el) => {
  const panel = $('#live-panel'); el.disabled = true; panel.innerHTML = html`<div class="pad">${spinner('Asking Amazon, eBay, Etsy & Shopify…')}</div>`.s;
  try { const r = await get(`/live/search?q=${encodeURIComponent(el.dataset.q)}`); panel.innerHTML = liveResults({ ...r, catalog: [], query: '' }).s; } catch (e) { panel.innerHTML = html`<div class="alert bad">${e.message}</div>`.s; }
  el.disabled = false; el.innerHTML = html`${icon('refresh', 16)} Refresh`.s;
};

actions['track-open'] = (el) => {
  if (!S.user) { toast('Log in to set price alerts.', 'err'); return go(`/login?next=${encodeURIComponent(location.pathname)}`); }
  const price = Number(el.dataset.price);
  openModal({ title: 'Price alert', body: html`<form data-form="track" data-id="${el.dataset.id}"><p class="muted">We will notify you when any store reaches this price. Current best: <b>${pkr(price)}</b></p><label>Target price (PKR)<input type="number" name="target" min="1" step="1" required value="${Math.round(price * 0.95)}"></label><div class="row end gap"><button class="btn primary">${icon('bell', 16)} Set alert</button></div></form>`.s });
};
forms.track = async (f) => {
  try { await post('/tracking', { product_id: Number(f.dataset.id), target_price: Number(new FormData(f).get('target')) }); closeModal(); toast('Price alert saved'); go(location.pathname, { replace: true }); }
  catch (e) { toast(e.message, 'err'); }
};
void dateStr; void scorePill;
