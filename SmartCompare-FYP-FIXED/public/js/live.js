// Live store results (Amazon / eBay / Etsy / Shopify): rendering + "add to compare" + image helper
import { html, icon, money, pkr, S, actions, toast, trayAdd, trayRemove, inTray, TRAY_MAX, $$ } from './core.js';
import { platformChip, img, stars, productCard } from './components.js';

const STORE = new Map();                    // key -> comparable (so buttons can find it)
const NAMES = { amazon: 'Amazon', ebay: 'eBay', etsy: 'Etsy', shopify: 'Shopify' };

export function notesStrip(notes = {}) {
  const items = Object.entries(notes);
  if (!items.length) return '';
  return html`<div class="pstats">${items.map(([id, n]) => {
    if (n.ok) return html`<span class="pstat ok">${icon('check', 14)} ${NAMES[id]} · ${n.count} offer${n.count === 1 ? '' : 's'}</span>`;
    const msg = String(n.error || (n.configured === false ? `API key needed — open on ${NAMES[id]}` : 'unavailable')).slice(0, 80);
    const cls = n.configured === false ? 'warn' : 'bad';
    const title = `${n.configured === false ? 'Add the API key in Vercel → Environment Variables for live prices. ' : ''}${n.error || ''}`.trim();
    return n.deeplink
      ? html`<a class="pstat ${cls}" href="${n.deeplink}" target="_blank" rel="noopener noreferrer" title="${title}">${icon('alert', 14)} ${NAMES[id]} · ${msg} ${icon('ext', 12)}</a>`
      : html`<span class="pstat ${cls}" title="${title}">${icon('alert', 14)} ${NAMES[id]} · ${msg}</span>`;
  })}</div>`;
}

export function liveCard(g, { partial = false } = {}) {
  STORE.set(g.key, g);
  const added = inTray(g.key), many = g.offers.length > 1;
  return html`<article class="lcard" data-key="${g.key}">
    <div class="lc-img">${img(g.image, g.name)}</div>
    <div class="lc-body">
      <h3 title="${g.name}">${g.name}</h3>
      <div class="muted small row gap wrap">${g.brand && html`<span>${g.brand}</span>`}${g.rating ? stars(g.rating) : ''}${g.review_count > 0 && html`<span>${g.review_count.toLocaleString('en-US')} reviews</span>`}</div>
      <div class="lc-offers">${g.offers.map((o) => html`<div class="lc-offer ${o.is_best_price && many ? 'best' : ''}">
        <div class="lc-o-top">${platformChip(o.platform)}<span class="tag live">LIVE</span>${o.is_best_price && many && html`<span class="tag ok">Best price</span>`}${o.condition && html`<span class="muted small">${o.condition}</span>`}</div>
        <div class="lc-o-price">${o.price > 0 ? html`<b>${money(o.price, o.currency)}</b>${o.original_price > 0 && html`<s class="muted small">${money(o.original_price, o.currency)}</s>`}${o.currency !== 'PKR' && html`<span class="muted small">≈ ${pkr(o.price_pkr)}</span>`}` : html`<span class="muted">Price not available</span>`}</div>
        ${o.title && o.title !== g.name && html`<div class="muted small ellipsis" title="${o.title}">${o.title}</div>`}
        <div class="row gap wrap small muted">${o.seller && html`<span>${o.seller}</span>`}${o.shipping && o.shipping !== '—' && html`<span>Shipping: ${o.shipping}</span>`}${o.availability === 'out_of_stock' && html`<span class="tag bad">Out of stock</span>`}${o.url && html`<a class="visit" href="${o.url}" target="_blank" rel="noopener noreferrer sponsored">Visit store ${icon('ext', 12)}</a>`}</div>
      </div>`)}</div>
      ${partial && html`<div class="partial"><p class="small">${icon('alert', 14)} We could not read the price from this site (it may block bots). Enter it to include this item in the comparison:</p><div class="row gap"><input type="number" min="0" step="any" placeholder="Price" data-pp="${g.key}" aria-label="Price"><select data-pc="${g.key}" aria-label="Currency">${['USD', 'PKR', 'EUR', 'GBP', 'AED'].map((c) => html`<option>${c}</option>`)}</select></div></div>`}
      <div class="row gap wrap"><button class="btn sm ${added ? 'on' : 'primary'}" data-action="live-add" data-key="${g.key}" aria-pressed="${String(added)}">${icon(added ? 'check' : 'plus', 15)} ${added ? 'In comparison' : 'Add to compare'}</button></div>
    </div></article>`;
}

export function liveResults(p) {
  const hasAny = p.groups.length || p.catalog?.length;
  return html`${p.identified && html`<div class="alert ok">${icon('camera', 18)}<div><b>We think this is: ${p.identified.name}</b>${p.identified.confidence != null && html` <span class="muted">(${Math.round(p.identified.confidence * 100)}% sure)</span>`}${p.identified.from === 'hint' && html` <span class="muted">— guessed from the file name</span>`}<div class="small muted">Searching for “${p.query}” on every store…</div></div></div>`}
    ${p.message && html`<div class="alert warn">${icon('alert', 18)}<div>${p.message}</div></div>`}
    ${p.query && html`<h2 class="h-sm">Results for “${p.query}”</h2>`}${notesStrip(p.notes)}
    ${p.catalog?.length > 0 && html`<h3 class="h-sm">From our catalogue (local stores)</h3><div class="grid products compact">${p.catalog.map(productCard)}</div>`}
    ${p.groups.length > 0 && html`<h3 class="h-sm">Live from the stores <span class="muted small">· prices fetched just now</span></h3><div class="lgrid">${p.groups.map((g) => liveCard(g))}</div>`}
    ${!hasAny && !p.message && html`<div class="empty small">${icon('search', 34)}<h3>No offers found</h3><p>Try a shorter name (brand + model). Use the “open on store” links above to search directly.</p></div>`}`;
}

export function linkResults(items) {
  return html`${items.map((it) => !it.ok
    ? html`<div class="alert bad">${icon('alert', 18)}<div><b>Could not read this link</b><div class="small">${it.url}</div><div class="small">${it.error}</div></div></div>`
    : html`<div class="link-result">
      ${it.notes?.length > 0 && !it.partial && html`<div class="alert warn small">${icon('alert', 16)}<div>${it.notes.join(' · ')}</div></div>`}
      ${liveCard(it.comparable, { partial: it.partial })}
      ${it.comparable.offers.length > 1 && html`<div class="alert ok small">${icon('globe', 16)}<div>We also found the same product on ${it.comparable.offers.length - 1} other store${it.comparable.offers.length > 2 ? 's' : ''} — see the offers above.</div></div>`}
      ${it.cross_notes && notesStrip(it.cross_notes)}
      ${it.catalog_match && html`<h3 class="h-sm">Also in our catalogue</h3><div class="grid products compact">${productCard(it.catalog_match)}</div>`}</div>`)}`;
}

actions['live-add'] = (el) => {
  const key = el.dataset.key; let g = STORE.get(key); if (!g) return;
  if (inTray(key)) { trayRemove(key); }
  else {
    if (g.offers[0].price <= 0) {                                   // manual price for blocked pages
      const v = parseFloat($$(`[data-pp="${key}"]`)[0]?.value), cur = $$(`[data-pc="${key}"]`)[0]?.value || 'USD';
      if (!(v > 0)) return toast('Enter the price first, then add the product.', 'err');
      g = { ...g, offers: [{ ...g.offers[0], price: v, currency: cur }] };
    }
    const r = trayAdd({ key, kind: 'live', data: g });
    if (r === 'full') return toast(`You can compare up to ${TRAY_MAX} products. Remove one first.`, 'err');
    toast('Added to comparison');
  }
  const on = inTray(key);
  el.className = `btn sm ${on ? 'on' : 'primary'}`; el.setAttribute('aria-pressed', on);
  el.innerHTML = html`${icon(on ? 'check' : 'plus', 15)} ${on ? 'In comparison' : 'Add to compare'}`.s;
};

/** resize a photo in the browser so the upload stays small (<~600 KB) */
export function compressImage(file, max = 1024) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return reject(new Error('Please choose a JPG, PNG or WebP image.'));
    if (file.size > 12 * 1024 * 1024) return reject(new Error('That image is too large (max 12 MB).'));
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', 0.82));
    };
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that image.')); };
    im.src = url;
  });
}
void S;
