// Reusable UI pieces
import { html, raw, esc, icon, pkr, money, fmtNum, S, inTray, PLACEHOLDER } from './core.js';

const COLORS = { Amazon: '#d97706', eBay: '#e11d48', Etsy: '#ea580c', Shopify: '#16a34a', Daraz: '#f97316', PriceOye: '#0d9488', Shophive: '#7c3aed', Telemart: '#be123c', iShopping: '#15803d', Mercantile: '#a16207', 'Samsung PK': '#334155' };
export const platformColor = (n) => COLORS[n] || `hsl(${[...String(n)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0)} 55% 40%)`;
export const platformChip = (name) => html`<span class="pchip"><i style="background:${platformColor(name)}">${String(name || '?')[0].toUpperCase()}</i>${name}</span>`;

export const img = (src, alt = '', cls = '') => html`<img class="${cls}" src="${src || PLACEHOLDER}" alt="${alt}" loading="lazy" decoding="async">`;
export const stars = (r) => (r ? html`<span class="stars" title="${r} out of 5">${icon('star', 14)}<b>${Number(r).toFixed(1)}</b></span>` : html`<span class="muted small">No rating</span>`);

export function scorePill(sc) {
  if (!sc) return '';
  return html`<span class="score" style="--c:${sc.color}" title="Smart Score: price 35%, rating 30%, reviews 15%, discount 10%, shipping 10%"><b>${sc.score}</b><small>${sc.label}</small></span>`;
}

export function scoreRing(sc, size = 64) {
  const r = 26, c = 2 * Math.PI * r, off = c * (1 - sc.score / 100);
  return raw(`<div class="ring" style="width:${size}px;height:${size}px" title="Smart Score ${sc.score}/100"><svg viewBox="0 0 64 64" width="${size}" height="${size}"><circle cx="32" cy="32" r="${r}" fill="none" stroke="var(--border)" stroke-width="6"/><circle cx="32" cy="32" r="${r}" fill="none" stroke="${sc.color}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 32 32)"/></svg><span>${sc.score}</span></div>`);
}

export function productCard(p) {
  const fav = S.favs.has(p.id), tr = inTray(`c${p.id}`);
  return html`<article class="pcard">
    <a class="pimg" href="/product/${p.id}" aria-label="${p.name}">${img(p.image, p.name)}${p.badge && html`<span class="pbadge" style="background:${p.badge_color || 'var(--primary)'}">${p.badge}</span>`}${p.discount_pct > 0 && html`<span class="pdisc">-${p.discount_pct}%</span>`}</a>
    <button class="fav ${fav ? 'on' : ''}" data-action="fav" data-id="${p.id}" aria-label="${fav ? 'Remove from favourites' : 'Save to favourites'}" aria-pressed="${String(fav)}">${icon('heart', 18)}</button>
    <div class="pbody">
      <div class="pmeta"><span>${p.category_name || p.brand}</span>${stars(p.rating)}</div>
      <h3 class="ptitle"><a href="/product/${p.id}">${p.name}</a></h3>
      <div class="pprice"><span class="muted small">From</span> <b>${pkr(p.lowest_pkr)}</b>${p.highest_orig_pkr > p.lowest_pkr && html`<s>${pkr(p.highest_orig_pkr)}</s>`}</div>
      <div class="muted small">${p.store_count} stores · best on ${p.best_store}</div>
      <div class="pactions"><a class="btn sm primary" href="/product/${p.id}">View deals</a><button class="btn sm ${tr ? 'on' : 'ghost'}" data-action="tray-toggle" data-id="${p.id}" data-name="${p.name}" aria-pressed="${String(tr)}">${icon(tr ? 'check' : 'scale', 15)} ${tr ? 'Added' : 'Compare'}</button></div>
    </div>
  </article>`;
}

export const productGrid = (items) => html`<div class="grid products">${items.map(productCard)}</div>`;
export const skeletonGrid = (n = 8) => raw(`<div class="grid products">${'<div class="pcard sk"><div class="pimg sk-box"></div><div class="pbody"><div class="sk-line w60"></div><div class="sk-line"></div><div class="sk-line w40"></div></div></div>'.repeat(n)}</div>`);
export const spinner = (text = 'Loading…') => html`<div class="loading"><span class="spin"></span><span>${text}</span></div>`;

export const emptyState = (ic, title, text, cta) => html`<div class="empty">${icon(ic, 40)}<h3>${title}</h3><p>${text}</p>${cta && html`<a class="btn primary" href="${cta.href}">${cta.label}</a>`}</div>`;

export const pageHead = (title, sub, right) => html`<div class="page-head"><div><h1>${title}</h1>${sub && html`<p class="muted">${sub}</p>`}</div>${right && html`<div class="row gap wrap">${right}</div>`}</div>`;

export function pagination(page, pages, href) {
  if (pages <= 1) return '';
  const nums = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return html`<nav class="pager" aria-label="Pagination">${page > 1 && html`<a class="btn sm ghost" href="${href(page - 1)}">← Prev</a>`}${nums.map((n, i) => html`${i > 0 && n - nums[i - 1] > 1 && html`<span class="muted">…</span>`}<a class="btn sm ${n === page ? 'primary' : 'ghost'}" href="${href(n)}" ${n === page ? raw('aria-current="page"') : ''}>${n}</a>`)}${page < pages && html`<a class="btn sm ghost" href="${href(page + 1)}">Next →</a>`}</nav>`;
}

// ── tiny SVG charts (theme aware, no library) ──
export function lineChart(points, { h = 200, fmt = pkr } = {}) {
  if (!points || points.length < 2) return html`<p class="muted">Not enough history yet.</p>`;
  const W = 640, pad = { l: 8, r: 8, t: 14, b: 26 };
  const ys = points.map((p) => p.p), min = Math.min(...ys), max = Math.max(...ys), span = max - min || 1;
  const x = (i) => pad.l + (i / (points.length - 1)) * (W - pad.l - pad.r), y = (v) => pad.t + (1 - (v - min) / span) * (h - pad.t - pad.b);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.p).toFixed(1)}`).join(' ');
  const area = `${d} L${x(points.length - 1).toFixed(1)},${h - pad.b} L${x(0).toFixed(1)},${h - pad.b} Z`;
  const dots = points.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.p).toFixed(1)}" r="3.5" fill="var(--primary)"><title>${esc(p.d)}: ${esc(fmt(p.p))}</title></circle>`).join('');
  const lbl = (i, a) => `<text x="${x(i).toFixed(1)}" y="${h - 8}" text-anchor="${a}" class="axis">${esc(new Date(points[i].d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))}</text>`;
  return raw(`<svg class="chart" viewBox="0 0 ${W} ${h}" role="img" aria-label="Price history chart"><defs><linearGradient id="lg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--primary)" stop-opacity=".28"/><stop offset="1" stop-color="var(--primary)" stop-opacity="0"/></linearGradient></defs><path d="${area}" fill="url(#lg)"/><path d="${d}" fill="none" stroke="var(--primary)" stroke-width="2.5" stroke-linejoin="round"/>${dots}<text x="${pad.l}" y="${pad.t - 2}" class="axis">${esc(fmt(max))}</text><text x="${W - pad.r}" y="${pad.t - 2}" text-anchor="end" class="axis">low ${esc(fmt(min))}</text>${lbl(0, 'start')}${lbl(points.length - 1, 'end')}</svg>`);
}

export function barChart(items, { h = 180 } = {}) {
  const max = Math.max(1, ...items.map((i) => i.n)), W = 640, bw = W / items.length;
  const bars = items.map((it, i) => { const bh = Math.max(3, (it.n / max) * (h - 44)); return `<g><rect x="${(i * bw + bw * 0.18).toFixed(1)}" y="${(h - 26 - bh).toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${bh.toFixed(1)}" rx="6" fill="var(--primary)" opacity="${it.n ? 1 : 0.25}"><title>${esc(it.d)}: ${it.n}</title></rect><text x="${(i * bw + bw / 2).toFixed(1)}" y="${(h - 26 - bh - 6).toFixed(1)}" text-anchor="middle" class="axis">${it.n}</text><text x="${(i * bw + bw / 2).toFixed(1)}" y="${h - 8}" text-anchor="middle" class="axis">${esc(new Date(it.d).toLocaleDateString('en-GB', { weekday: 'short' }))}</text></g>`; }).join('');
  return raw(`<svg class="chart" viewBox="0 0 ${W} ${h}" role="img" aria-label="Bar chart">${bars}</svg>`);
}

// ── store offers table (product page + live results) ──
export function offersTable(offers, { showScore = true } = {}) {
  return html`<div class="tablewrap"><table class="table offers"><thead><tr><th>Store</th><th>Price</th><th class="hide-sm">Delivery</th><th class="hide-sm">Rating</th>${showScore && html`<th>Score</th>`}<th></th></tr></thead><tbody>${offers.map((o) => html`<tr class="${o.is_best_price ? 'best' : ''}">
    <td>${platformChip(o.platform)}${o.is_best_price && offers.length > 1 && html`<span class="tag ok">Best price</span>`}${o.live && html`<span class="tag live">LIVE</span>`}<div class="muted small">${o.seller}${o.condition && ` · ${o.condition}`}</div></td>
    <td><b>${money(o.price, o.currency)}</b>${o.original_price > 0 && html`<s class="muted small">${money(o.original_price, o.currency)}</s>`}${o.discount_pct > 0 && html`<span class="tag warn">-${o.discount_pct}%</span>`}${o.currency !== 'PKR' && html`<div class="muted small">≈ ${pkr(o.price_pkr)}</div>`}</td>
    <td class="hide-sm">${o.shipping}${o.delivery_days && html`<div class="muted small">${o.delivery_days}</div>`}${o.availability === 'out_of_stock' && html`<div class="tag bad">Out of stock</div>`}</td>
    <td class="hide-sm">${o.rating ? stars(o.rating) : html`<span class="muted">—</span>`}</td>
    ${showScore && html`<td>${scorePill(o.score)}</td>`}
    <td>${o.url ? html`<a class="btn sm primary" href="${o.url}" target="_blank" rel="noopener noreferrer sponsored">Visit ${icon('ext', 14)}</a>` : ''}</td></tr>`)}</tbody></table></div>`;
}

export const kpi = (ic, label, value, sub) => html`<div class="kpi"><span class="kpi-ic">${icon(ic, 20)}</span><div><div class="muted small">${label}</div><b class="kpi-v">${value}</b>${sub && html`<div class="muted small">${sub}</div>`}</div></div>`;
export const statusTag = (s) => html`<span class="tag ${{ completed: 'ok', replied: 'ok', active: 'ok', read: 'info', unread: 'warn', pending: 'warn', failed: 'bad', refunded: 'info' }[s] || 'info'}">${s}</span>`;
void fmtNum;
