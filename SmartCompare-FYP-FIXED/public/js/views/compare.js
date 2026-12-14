import { html, raw, icon, money, pkr, S, actions, forms, toast, trayAdd, trayRemove, trayClear, inTray, saveTray, TRAY_MAX, $, $$, openModal, closeModal, esc } from '../core.js';
import { get, post } from '../api.js';
import { go } from '../router.js';
import { pageHead, img, platformChip, stars, scoreRing, spinner, emptyState } from '../components.js';
import { liveResults, linkResults, compressImage } from '../live.js';

const PLATS = [['amazon', 'Amazon'], ['ebay', 'eBay'], ['etsy', 'Etsy'], ['shopify', 'Shopify']];
const selected = () => { try { const v = JSON.parse(localStorage.getItem('sc.platforms')); if (Array.isArray(v) && v.length) return v; } catch { /* default */ } return PLATS.map((p) => p[0]); };
const picked = () => { const v = $$('[name="plat"]:checked').map((c) => c.value); return v.length ? v : PLATS.map((p) => p[0]); };

export function finderHTML() {
  const sel = selected(), st = Object.fromEntries((S.meta?.platforms || []).map((p) => [p.id, p]));
  return html`<div class="card finder">
    <div class="tabs" role="tablist" aria-label="How do you want to compare?">
      <button role="tab" class="on" data-action="tab" data-tab="name" aria-selected="true">${icon('search', 16)} Name</button>
      <button role="tab" data-action="tab" data-tab="link" aria-selected="false">${icon('link', 16)} Product link</button>
      <button role="tab" data-action="tab" data-tab="photo" aria-selected="false">${icon('camera', 16)} Photo</button></div>
    <div data-panel="name"><form class="row gap finder-row" data-form="find-name"><input name="q" placeholder="e.g. Sony WH-1000XM5, iPhone 16, leather wallet…" aria-label="Product name" required minlength="2" autocomplete="off"><button class="btn primary">${icon('zap', 16)} Compare live</button></form></div>
    <div data-panel="link" hidden><form data-form="find-link" novalidate>
      <p class="muted small">Paste <b>2 or 3 product links</b> to compare them side by side (Amazon, eBay, Etsy, Shopify or any shop). With a single link we also look for the same product on the other stores.</p>
      <div class="link-inputs">${[1, 2, 3].map((i) => html`<label class="linkrow"><span class="n">${i}</span><input name="url${i}" inputmode="url" autocomplete="off" spellcheck="false" placeholder="${['https://www.amazon.com/dp/…', 'https://www.ebay.com/itm/…', 'https://www.etsy.com/listing/…  (optional)'][i - 1]}" aria-label="Product link ${i}"></label>`)}</div>
      <div class="row gap wrap between"><span class="muted small">Tip: you can paste all links into the first box, separated by spaces.</span><button class="btn primary">${icon('scale', 16)} Compare these links</button></div></form></div>
    <div data-panel="photo" hidden>
      <label class="drop" id="drop" tabindex="0">${icon('upload', 28)}<b>Drop a product photo here or click to upload</b><span class="muted small">JPG, PNG or WebP · we recognise the product and find it on every store</span><input type="file" id="photo-input" accept="image/*" hidden></label>
      <div id="photo-preview" class="row gap" hidden></div>
      ${S.meta && !S.meta.features.vision && html`<p class="muted small">${icon('alert', 14)} Photo recognition needs an AI key on the server. Without it the file name is used as a hint — or type the product name below.</p>`}
      <form class="row gap finder-row" data-form="find-photo-hint"><input name="hint" placeholder="Optional: type what the product is (helps if the photo is unclear)" aria-label="Product hint"><button class="btn ghost">Search</button></form></div>
    <div class="platform-pick"><span class="muted small">Stores:</span>${PLATS.map(([id, name]) => html`<label class="pick ${sel.includes(id) ? 'on' : ''}"><input type="checkbox" name="plat" value="${id}" ${sel.includes(id) ? raw('checked') : ''} data-action="plat-pick"><span>${name}${st[id] && !st[id].configured && id !== 'shopify' ? html` <i title="Optional API key not set — public-page search is used, with a direct store link if the store blocks bots">🔑</i>` : ''}</span></label>`)}</div>
  </div><div id="find-results" aria-live="polite"></div>`;
}

const resultsEl = () => $('#find-results');
const busy = (t) => { const el = resultsEl(); if (el) el.innerHTML = html`<div class="card pad">${spinner(t)}</div>`.s; el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
const fail = (e) => { const el = resultsEl(); if (el) el.innerHTML = html`<div class="alert bad">${icon('alert', 18)}<div>${e.message}</div></div>`.s; };

export async function runName(q) {
  busy(`Searching ${picked().length} stores for “${q}”…`);
  try { resultsEl().innerHTML = liveResults(await get(`/live/search?q=${encodeURIComponent(q)}&platforms=${picked().join(',')}`)).s; } catch (e) { fail(e); }
}
export async function runLinks(input) {
  const urls = [...new Set((Array.isArray(input) ? input : String(input).split(/[\s,]+/)).map((u) => u.trim()).filter(Boolean))].slice(0, 3);
  if (!urls.length) return toast('Paste at least one product link.', 'err');
  busy(`Reading ${urls.length} link${urls.length > 1 ? 's' : ''}${urls.length === 1 ? ' and checking the other stores' : ''}…`);
  try {
    const { items } = await post('/live/link', { urls });
    const usable = items.filter((i) => i.ok && i.comparable.offers[0]?.price > 0).map((i) => ({ key: i.comparable.key, kind: 'live', data: i.comparable }));
    if (urls.length >= 2 && usable.length) { S.tray = usable.slice(0, TRAY_MAX); saveTray(); }      // 2-3 links = compare them right now
    resultsEl().innerHTML = linkResults(items).s;                                                  // (render after the tray is set so the buttons show "In comparison")
    if (urls.length >= 2 && usable.length) {
      toast(usable.length > 1 ? `${usable.length} products added to the comparison table` : 'Added to the comparison. Add the missing prices to compare the rest.', usable.length > 1 ? 'ok' : 'err');
      setTimeout(() => $('#tray-bar')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
    } else if (urls.length >= 2) toast('Could not read prices from these links. Type the prices in the cards below to compare.', 'err');
  } catch (e) { fail(e); }
}
export async function runImage(dataUrl, filename = '', hint = '') {
  busy('Recognising the product…');
  try { const p = await post('/live/image', { image: dataUrl, filename, hint, platforms: picked() }); resultsEl().innerHTML = liveResults({ ...p, groups: p.groups || [] }).s; } catch (e) { fail(e); }
}

let lastPhoto = null;
async function handlePhoto(file) {
  try {
    const data = await compressImage(file); lastPhoto = { data, name: file.name };
    const pv = $('#photo-preview'); pv.hidden = false; pv.innerHTML = html`<img class="thumb" src="${data}" alt="Your photo"><div><b>${file.name}</b><div class="muted small">Ready — analysing…</div></div>`.s;
    await runImage(data, file.name);
  } catch (e) { toast(e.message, 'err'); }
}

// ── comparison table ──
function table({ items, verdict, spec_keys }) {
  const w = (key, k) => (verdict[k] === key && items.length > 1 ? 'win' : '');
  const row = (label, fn, cls) => html`<tr class="${cls || ''}"><th scope="row">${label}</th>${items.map((it) => html`<td class="${cls === 'rowkey' ? '' : w(it.key, cls)}">${fn(it)}</td>`)}</tr>`;
  const best = (it) => it.best;
  return html`
    <div class="card verdict"><span class="trophy">🏆</span><div><b>${verdict.summary}</b>${verdict.savings_pkr > 0 && html`<div class="muted small">Price gap between the cheapest and the dearest: ${pkr(verdict.savings_pkr)}</div>`}</div></div>
    <div class="tablewrap cmp"><table class="cmp-table"><thead><tr><th></th>${items.map((it) => html`<th><div class="cmp-head"><button class="icon-btn x" data-action="tray-remove" data-key="${it.key}" aria-label="Remove ${it.name}">${icon('x', 15)}</button>${img(it.image, it.name)}<a href="${it.kind === 'catalog' ? it.url : it.url || '#'}" ${it.kind === 'live' ? raw('target="_blank" rel="noopener noreferrer"') : ''}>${it.name}</a>${it.kind === 'live' && html`<span class="tag live">LIVE</span>`}</div></th>`)}</tr></thead><tbody>
      ${row('Smart Score', (it) => html`<div class="row gap center-y">${scoreRing(it.score)}<div><b>${it.score.label}</b>${verdict.best_value === it.key && items.length > 1 && html`<div class="tag ok">Best value</div>`}</div></div>`, 'best_value')}
      ${row('Best price', (it) => best(it) ? html`<b class="big">${money(best(it).price, best(it).currency)}</b>${best(it).currency !== 'PKR' && html`<div class="muted small">≈ ${pkr(best(it).price_pkr)}</div>`}<div>${platformChip(best(it).platform)}</div>${verdict.cheapest === it.key && items.length > 1 && html`<div class="tag ok">Cheapest</div>`}` : '—', 'cheapest')}
      ${row('Rating', (it) => html`${it.rating ? stars(it.rating) : '—'}${verdict.top_rated === it.key && items.length > 1 && it.rating && html`<div class="tag ok">Top rated</div>`}`, 'top_rated')}
      ${row('Reviews', (it) => it.review_count ? it.review_count.toLocaleString('en-US') : '—')}
      ${row('Discount', (it) => (best(it)?.discount_pct ? html`<span class="tag warn">-${best(it).discount_pct}%</span>` : '—'))}
      ${row('Shipping', (it) => best(it)?.shipping || '—')}
      ${row('Availability', (it) => ({ in_stock: 'In stock', limited: 'Limited', out_of_stock: 'Out of stock', unknown: 'Check store' }[best(it)?.availability] || '—'))}
      ${row('All stores', (it) => html`<div class="mini-offers">${it.offers.map((o) => html`<div>${platformChip(o.platform)} <b>${money(o.price, o.currency)}</b>${o.url && html` <a href="${o.url}" target="_blank" rel="noopener noreferrer sponsored" aria-label="Open ${o.platform}">${icon('ext', 13)}</a>`}</div>`)}</div>`)}
      ${spec_keys.length > 0 && html`<tr class="sep"><th colspan="${items.length + 1}">Specifications</th></tr>`}
      ${spec_keys.map((k) => row(k, (it) => (it.specs || []).find((s) => s.k === k)?.v || '—'))}
      <tr><th></th>${items.map((it) => html`<td>${it.kind === 'catalog' ? html`<a class="btn sm primary" href="${it.url}">View product</a>` : html`<a class="btn sm primary" href="${best(it)?.url || it.url}" target="_blank" rel="noopener noreferrer sponsored">Visit store ${icon('ext', 14)}</a>`}</td>`)}</tr>
    </tbody></table></div>`;
}

let reqId = 0;
const names = new Map();
export async function refreshTable() {
  const el = $('#cmp'); if (!el) return;
  const my = ++reqId;
  const bar = $('#tray-bar'); if (bar) bar.innerHTML = trayBar().s;
  if (!S.tray.length) { el.innerHTML = html`<div class="card">${emptyState('scale', 'Nothing to compare yet', 'Search by name, paste 2 or 3 product links, or upload a photo. Popular searches:')}<div class="row gap wrap center pad-b">${['Sony WH-1000XM5', 'iPhone 16', 'Samsung Galaxy S25', 'MacBook Air M3'].map((q) => html`<a class="chip" href="/compare?find=${encodeURIComponent(q)}">${icon('search', 13)} ${q}</a>`)}</div></div>`.s; return; }
  if (S.tray.length === 1) el.innerHTML = html`<div class="alert ok">${icon('scale', 18)}<div>Add at least one more product to see the side-by-side comparison. You can mix catalogue products with live Amazon / eBay / Etsy / Shopify results.</div></div>`.s;
  try {
    const data = await post('/compare/resolve', { ids: S.tray.filter((t) => t.kind === 'catalog').map((t) => t.id), live: S.tray.filter((t) => t.kind === 'live').map((t) => t.data) });
    if (my !== reqId) return;
    data.items.forEach((it) => names.set(it.key, it.name)); const tb = $('#tray-bar'); if (tb) tb.innerHTML = trayBar().s;
    data.items.sort((a, b) => S.tray.findIndex((t) => t.key === a.key) - S.tray.findIndex((t) => t.key === b.key));
    if (S.tray.length > 1 || data.items.length > 1) el.innerHTML = table(data).s;
  } catch (e) { if (my === reqId) el.innerHTML = html`<div class="alert bad">${e.message}</div>`.s; }
}

const trayBar = () => html`<div class="row gap wrap between center-y"><div class="row gap wrap center-y"><b>Your comparison (${S.tray.length}/${TRAY_MAX})</b>${S.tray.map((t) => html`<span class="chip">${(t.kind === 'live' ? t.data.name : t.name || names.get(t.key) || `Product #${t.id}`).slice(0, 26)}<button data-action="tray-remove" data-key="${t.key}" aria-label="Remove">${icon('x', 13)}</button></span>`)}</div>
  <div class="row gap wrap">${S.tray.length > 1 && html`<button class="btn sm ghost" data-action="cmp-save">${icon('heart', 15)} Save</button><button class="btn sm ghost" data-action="cmp-share">${icon('link', 15)} Copy link</button>`}${S.tray.length > 0 && html`<button class="btn sm ghost" data-action="tray-clear">${icon('trash', 15)} Clear</button>`}</div></div>`;

export default async function compare(ctx) {
  ctx.title = 'Compare products';
  let auto = null;
  if (ctx.query.ids) {
    S.tray = ctx.query.ids.split(',').map((x) => parseInt(x, 10)).filter(Boolean).slice(0, TRAY_MAX).map((id) => ({ key: `c${id}`, kind: 'catalog', id })); saveTray();
  } else if (ctx.query.saved) {
    const s = await get(`/comparisons/${encodeURIComponent(ctx.query.saved)}`);
    S.tray = [...s.ids.map((id) => ({ key: `c${id}`, kind: 'catalog', id })), ...s.live.map((l) => ({ key: l.key, kind: 'live', data: l }))].slice(0, TRAY_MAX); saveTray();
  }
  if (ctx.query.find) auto = ['name', ctx.query.find]; else if (ctx.query.link) auto = ['link', ctx.query.link]; else if (ctx.query.photo) auto = ['photo'];
  if (Object.keys(ctx.query).length) history.replaceState({}, '', '/compare');
  ctx.mounts.push(() => {
    refreshTable();
    if (!auto) return;
    if (auto[0] === 'name') { activateTab('name'); $('[name="q"]').value = auto[1]; runName(auto[1]); }
    if (auto[0] === 'link') { activateTab('link'); auto[1].split(/[\s,]+/).filter(Boolean).slice(0, 3).forEach((u, i) => { $(`[name="url${i + 1}"]`).value = u; }); runLinks(auto[1]); }
    if (auto[0] === 'photo') { const d = sessionStorage.getItem('sc.pendingImage'); const n = sessionStorage.getItem('sc.pendingName') || ''; sessionStorage.removeItem('sc.pendingImage'); if (d) { activateTab('photo'); lastPhoto = { data: d, name: n }; const pv = $('#photo-preview'); pv.hidden = false; pv.innerHTML = html`<img class="thumb" src="${d}" alt="Your photo"><b>${n}</b>`.s; runImage(d, n); } }
  });
  return html`<section class="wrap">
    ${pageHead('Compare products', 'Search by name, paste a link or upload a photo — live prices from Amazon, eBay, Etsy & Shopify, side by side with our catalogue.')}
    ${finderHTML()}
    <div class="card tray" id="tray-bar">${trayBar()}</div>
    <div id="cmp"></div></section>`;
}

function activateTab(t) {
  $$('.finder [role="tab"]').forEach((b) => { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  $$('.finder [data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== t; });
}

actions.tab = (el) => activateTab(el.dataset.tab);
actions['plat-pick'] = (el) => { el.closest('.pick').classList.toggle('on', el.checked); try { localStorage.setItem('sc.platforms', JSON.stringify(picked())); } catch { /* blocked */ } };
forms['find-name'] = (f) => runName(new FormData(f).get('q').trim());
forms['find-link'] = (f) => runLinks([1, 2, 3].flatMap((i) => String(new FormData(f).get(`url${i}`) || '').split(/[\s,]+/)));
forms['find-photo-hint'] = (f) => { const hint = new FormData(f).get('hint').trim(); if (!hint) return toast('Type a product name or upload a photo first.', 'err'); lastPhoto?.data ? runImage(lastPhoto.data, lastPhoto.name, hint) : runName(hint); };

document.addEventListener('change', (e) => { if (e.target.id === 'photo-input' && e.target.files[0]) handlePhoto(e.target.files[0]); });
document.addEventListener('dragover', (e) => { if (e.target.closest('#drop')) { e.preventDefault(); $('#drop').classList.add('over'); } });
document.addEventListener('dragleave', (e) => { if (e.target.closest('#drop')) $('#drop')?.classList.remove('over'); });
document.addEventListener('drop', (e) => { if (e.target.closest('#drop')) { e.preventDefault(); $('#drop').classList.remove('over'); if (e.dataTransfer.files[0]) handlePhoto(e.dataTransfer.files[0]); } });
document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.id === 'drop') { e.preventDefault(); $('#photo-input').click(); } });
document.addEventListener('tray', () => { if ($('#cmp')) refreshTable(); });

actions['tray-toggle'] = (el) => {
  const key = `c${el.dataset.id}`;
  if (inTray(key)) { trayRemove(key); toast('Removed from comparison'); }
  else { const r = trayAdd({ key, kind: 'catalog', id: Number(el.dataset.id), name: el.dataset.name || '' }); if (r === 'full') return toast(`You can compare up to ${TRAY_MAX} products. Remove one first.`, 'err'); toast('Added to comparison'); }
  const on = inTray(key); el.className = `btn sm ${on ? 'on' : 'ghost'}`; el.setAttribute('aria-pressed', on);
  el.innerHTML = html`${icon(on ? 'check' : 'scale', 15)} ${on ? 'Added' : 'Compare'}`.s;
};
actions['tray-remove'] = (el) => { trayRemove(el.dataset.key); };
actions['tray-clear'] = () => { trayClear(); };
actions['cmp-share'] = async () => {
  if (S.tray.some((t) => t.kind === 'live')) return toast('Live items cannot be shared by link — save the comparison instead (log in).', 'err');
  const url = `${location.origin}/compare?ids=${S.tray.map((t) => t.id).join(',')}`;
  try { await navigator.clipboard.writeText(url); toast('Link copied to clipboard'); } catch { openModal({ title: 'Share link', body: html`<input readonly value="${url}" onfocus="this.select()" style="width:100%">`.s }); }
};
actions['cmp-save'] = () => {
  if (!S.user) { toast('Log in to save comparisons.', 'err'); return go('/login?next=/compare'); }
  openModal({ title: 'Save comparison', body: html`<form data-form="cmp-save"><label>Name<input name="name" value="My comparison" required maxlength="100"></label><div class="row end gap"><button class="btn primary">Save</button></div></form>`.s });
};
forms['cmp-save'] = async (f) => {
  try {
    await post('/comparisons', { name: new FormData(f).get('name'), ids: S.tray.filter((t) => t.kind === 'catalog').map((t) => t.id), live: S.tray.filter((t) => t.kind === 'live').map((t) => t.data) });
    closeModal(); toast('Comparison saved to your dashboard');
  } catch (e) { toast(e.message, 'err'); }
};
void esc;
