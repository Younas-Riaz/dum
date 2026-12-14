import { html, icon, S, actions, forms, toast, fmtNum } from '../core.js';
import { get } from '../api.js';
import { go } from '../router.js';
import { productGrid } from '../components.js';
import { compressImage } from '../live.js';

const STEPS = [['search', 'Search or paste', 'Type a product name, paste an Amazon / eBay / Etsy / Shopify link, or upload a photo.'], ['globe', 'We check every store', 'Live prices, ratings, delivery and discounts are fetched in real time and put side by side.'], ['trend', 'Pick the best deal', 'Our Smart Score ranks offers by price, rating, reviews, discount and shipping.']];
const FEATURES = [['zap', 'Smart Score', 'One 0-100 score that balances price, rating, reviews, discount and shipping.'], ['globe', 'Live store prices', 'Amazon, eBay, Etsy and Shopify results fetched the moment you search.'], ['camera', 'Search by photo', 'Snap or upload a product picture and we identify it and find the best price.'], ['bell', 'Price alerts', 'Set a target price and get notified as soon as any store hits it.'], ['chat', 'Albert AI Assistant', 'Ask in English or Roman Urdu — budget picks, comparisons, real site trends and more.'], ['phone', 'Responsive + dark mode', 'Preview mobile, tablet and desktop layouts and switch light / dark theme.']];

export default async function home(ctx) {
  ctx.title = 'Compare prices across Amazon, eBay, Etsy & Shopify';
  const d = await get('/home');
  const m = S.meta;
  const hasCatalog = d.trending.length > 0;
  return html`
  <section class="hero"><div class="wrap hero-in">
    <span class="eyebrow">${icon('zap', 14)} Live prices from Amazon · eBay · Etsy · Shopify</span>
    <h1>Compare smarter.<br><span class="grad">Pay less.</span></h1>
    <p class="lead">Find the best deal on any product in seconds — by name, by link or by photo.</p>
    <div class="card hero-find">
      <div class="tabs" role="tablist"><button role="tab" class="on" data-action="htab" data-tab="name" aria-selected="true">${icon('search', 16)} Name</button><button role="tab" data-action="htab" data-tab="link" aria-selected="false">${icon('link', 16)} Link</button><button role="tab" data-action="htab" data-tab="photo" aria-selected="false">${icon('camera', 16)} Photo</button></div>
      <div data-hpanel="name"><form class="row gap finder-row" data-form="hero-name"><input name="q" placeholder="Try “Sony WH-1000XM5” or “iPhone 16”" aria-label="Product name" required minlength="2"><button class="btn accent">Compare</button></form></div>
      <div data-hpanel="link" hidden><form class="row gap finder-row" data-form="hero-link"><input name="url" placeholder="Paste 1, 2 or 3 product links (Amazon, eBay, Etsy, Shopify…)" aria-label="Product links" required><button class="btn accent">Compare</button></form></div>
      <div data-hpanel="photo" hidden><label class="drop slim" tabindex="0">${icon('upload', 22)}<span><b>Upload a product photo</b><span class="muted small"> — we’ll recognise it</span></span><input type="file" id="hero-photo" accept="image/*" hidden></label></div>
    </div>
    <div class="hero-stats"><div><b>${m?.platforms?.length || 4}</b><span>Live stores</span></div><div><b>3 ways</b><span>Name · Link · Photo</span></div><div><b>0-100</b><span>Smart Score</span></div><div><b>24/7</b><span>Albert AI</span></div></div>
  </div></section>

  ${!hasCatalog && html`<section class="wrap sec"><div class="sec-head"><h2>Popular searches</h2></div><div class="row gap wrap">${['Sony WH-1000XM5', 'iPhone 16', 'Samsung Galaxy S25', 'MacBook Air M3', 'AirPods Pro', 'PlayStation 5', 'Nike Air Max', 'Kindle Paperwhite'].map((q) => html`<a class="chip lg" href="/compare?find=${encodeURIComponent(q)}">${icon('search', 14)} ${q}</a>`)}</div><p class="muted small gap-t">Tap a search to see live prices from Amazon, eBay, Etsy and Shopify side by side.</p></section>`}
  ${hasCatalog && html`<section class="wrap sec"><div class="sec-head"><h2>Shop by category</h2><a href="/products">All products ${icon('arrow', 15)}</a></div>
    <div class="grid cats">${(m?.categories || []).filter((c) => c.count > 0).map((c) => html`<a class="cat" href="/products?category=${c.slug}"><span class="cat-ic">${c.icon}</span><b>${c.name}</b><span class="muted small">${c.count} products</span></a>`)}</div></section>

  <section class="wrap sec"><div class="sec-head"><h2>Trending now</h2><a href="/products?sort=popular">See more ${icon('arrow', 15)}</a></div>${productGrid(d.trending.slice(0, 4))}</section>

  <section class="wrap sec"><div class="sec-head"><h2>Biggest discounts</h2><a href="/products?sort=discount">See more ${icon('arrow', 15)}</a></div>${productGrid(d.deals)}</section>`}

  <section class="wrap sec"><div class="sec-head center"><h2>How it works</h2></div>
    <div class="grid three">${STEPS.map(([ic, t, p], i) => html`<div class="card step"><span class="step-n">${i + 1}</span><span class="feat-ic">${icon(ic, 22)}</span><h3>${t}</h3><p class="muted">${p}</p></div>`)}</div></section>

  <section class="wrap sec"><div class="sec-head center"><h2>Everything you need to buy right</h2></div>
    <div class="grid three">${FEATURES.map(([ic, t, p]) => html`<div class="card feat"><span class="feat-ic">${icon(ic, 22)}</span><h3>${t}</h3><p class="muted">${p}</p></div>`)}</div></section>

  <section class="wrap sec"><div class="card cta"><div><h2>Ready to find your best deal?</h2><p>Create a free account to save favourites, set price alerts and keep your comparisons.</p></div><div class="row gap wrap"><a class="btn accent lg" href="${S.user ? '/compare' : '/signup'}">${S.user ? 'Start comparing' : 'Create free account'}</a><a class="btn ghost-light lg" href="/products">Browse products</a></div></div></section>`;
}

actions.htab = (el) => {
  const t = el.dataset.tab;
  document.querySelectorAll('.hero-find [role="tab"]').forEach((b) => { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  document.querySelectorAll('[data-hpanel]').forEach((p) => { p.hidden = p.dataset.hpanel !== t; });
};
forms['hero-name'] = (f) => go(`/compare?find=${encodeURIComponent(new FormData(f).get('q').trim())}`);
forms['hero-link'] = (f) => go(`/compare?link=${encodeURIComponent(new FormData(f).get('url').trim())}`);
document.addEventListener('change', async (e) => {
  if (e.target.id !== 'hero-photo' || !e.target.files[0]) return;
  try { const f = e.target.files[0]; sessionStorage.setItem('sc.pendingImage', await compressImage(f)); sessionStorage.setItem('sc.pendingName', f.name); go('/compare?photo=1'); } catch (err) { toast(err.message, 'err'); }
});
document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.drop.slim')) { e.preventDefault(); e.target.querySelector('input').click(); } });
