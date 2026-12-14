import { html, raw, icon, S, actions, forms, toast, openModal, closeModal, confirmDialog, pkr, $ } from '../core.js';
import { post, get } from '../api.js';
import { go } from '../router.js';
import { pageHead } from '../components.js';
import { refreshSession } from '../session.js';
import { checkEmailSyntax, checkPassword } from '../validators.js';
import { refreshChrome } from '../shell.js';

// ───────── About
export function about(ctx) {
  ctx.title = 'About';
  return html`<section class="wrap narrow-lg">${pageHead('About SmartCompare', 'One search. Every store. The best deal.')}
    <div class="card prose"><h2>Why we built it</h2><p>Online prices change by the hour and every shop shows a different number. Checking five sites for one product wastes time and money. SmartCompare puts the offers from <b>Amazon, eBay, Etsy, Shopify</b> and local stores in one place and ranks them with a transparent <b>Smart Score</b>.</p></div>
    <div class="grid three gap-t">${[['zap', 'Smart Score', 'Price 35% · Rating 30% · Reviews 15% · Discount 10% · Shipping 10%. Every point of the score is explained.'], ['globe', 'Real-time stores', 'Name, link or photo — we fetch the product from each store’s API or public product page.'], ['chat', 'Albert AI Assistant', 'Albert understands English and Roman Urdu, answers from real SmartCompare data and never invents prices.']].map(([ic, t, p]) => html`<div class="card feat"><span class="feat-ic">${icon(ic, 22)}</span><h3>${t}</h3><p class="muted">${p}</p></div>`)}</div>
    <div class="card prose gap-t"><h2>How the live comparison works</h2><ol><li><b>Link</b> — we detect the store, read the product (via the official API when available, otherwise the page’s structured data) and look for the same item elsewhere.</li><li><b>Photo</b> — AI recognises the product in your picture, then searches every store.</li><li><b>Name</b> — we query all selected stores in parallel and group identical products.</li></ol><p class="muted">Some stores need an API key or block automated access; in that case we show a direct search link instead of inventing prices.</p></div>
    <div class="card prose gap-t"><h2>Built with</h2><p>Node.js (ES modules) serverless API · vanilla-JS single-page frontend · PostgreSQL (Neon) · deployed on Vercel · source on GitHub.</p><p class="muted">BSCS Final Year Project · 2023-2027.</p></div></section>`;
}

// ───────── Contact
export function contact(ctx) {
  ctx.title = 'Contact';
  return html`<section class="wrap">${pageHead('Contact us', 'Questions, feedback or partnership ideas? We read every message.')}
    <div class="split"><form class="card form" data-form="contact" novalidate>
      <div class="row gap wrap"><label class="grow">Your name<input name="name" required maxlength="100" value="${S.user?.name || ''}" autocomplete="name"></label><label class="grow">Email<input type="email" name="email" required maxlength="150" value="${S.user?.email || ''}" autocomplete="email" data-validate="email"><small class="field-msg" data-for="email"></small></label></div>
      <label>Subject<input name="subject" maxlength="200" placeholder="How can we help?"></label>
      <label>Message<textarea name="message" rows="6" required minlength="10" maxlength="3000" placeholder="Write your message…"></textarea></label>
      <button class="btn primary lg">${icon('send', 17)} Send message</button><p class="muted small" id="contact-ok" hidden></p></form>
      <div class="stack"><div class="card"><span class="feat-ic">${icon('mail', 20)}</span><h3>Email</h3><p class="muted">hello@smartcompare.pk</p></div><div class="card"><span class="feat-ic">${icon('clock', 20)}</span><h3>Response time</h3><p class="muted">Usually within one working day.</p></div><div class="card"><span class="feat-ic">${icon('chat', 20)}</span><h3>Instant answers</h3><p class="muted">Ask Albert AI in the bottom-right corner — 24/7.</p></div></div></div></section>`;
}
forms.contact = async (f) => {
  if (!validateEmailInput(f.querySelector('[name="email"]'), true)) return;
  const b = f.querySelector('button'); b.disabled = true;
  try { await post('/contact', Object.fromEntries(new FormData(f))); f.reset(); const ok = $('#contact-ok'); ok.hidden = false; ok.textContent = '✓ Thank you! Your message has been sent.'; toast('Message sent — thank you!'); }
  catch (e) { toast(e.message, 'err'); }
  b.disabled = false;
};

// ───────── Pricing + sandbox checkout
export function pricing(ctx) {
  ctx.title = 'Pricing';
  const cur = S.user?.plan;
  return html`<section class="wrap">${pageHead('Simple pricing', 'Start free. Upgrade when you need more alerts and saved comparisons.')}
    <div class="grid three plans">${(S.meta?.plans || []).map((p) => html`<div class="card plan ${p.popular ? 'pop' : ''}">${p.popular && html`<span class="tag ok pop-tag">Most popular</span>`}<h3>${p.name}</h3><div class="price"><b>${p.price ? pkr(p.price) : 'Free'}</b>${p.price > 0 && html`<span class="muted">/month</span>`}</div>
      <ul>${p.features.map((f) => html`<li>${icon('check', 16)} ${f}</li>`)}</ul>
      ${cur === p.id ? html`<button class="btn ghost grow" disabled>Current plan</button>` : S.user ? html`<button class="btn ${p.popular ? 'primary' : 'ghost'} grow" data-action="subscribe" data-plan="${p.id}">${p.price ? `Choose ${p.name}` : 'Switch to Free'}</button>` : html`<a class="btn ${p.popular ? 'primary' : 'ghost'} grow" href="/signup">Get started</a>`}</div>`)}</div>
    <p class="muted center small gap-t">${icon('shield', 14)} Payments run in <b>sandbox (test) mode</b> — no real money is charged. Use card 4242 4242 4242 4242.</p></section>`;
}
actions.subscribe = async (el) => {
  const plan = S.meta.plans.find((p) => p.id === el.dataset.plan);
  if (!plan.price) {
    if (!(await confirmDialog('Switch to the Free plan? Your extra alerts and saved comparisons stay, but you cannot add new ones above the Free limits.', { danger: false, ok: 'Switch' }))) return;
    try { await post('/subscribe', { plan: 'free' }); await refreshSession(); refreshChrome(); toast('You are on the Free plan.'); go('/dashboard/settings'); } catch (e) { toast(e.message, 'err'); } return;
  }
  openModal({ title: `Upgrade to ${plan.name} — ${pkr(plan.price)}/mo`, body: html`<form class="form" data-form="checkout" data-plan="${plan.id}" autocomplete="off">
    <div class="alert ok small">${icon('shield', 16)}<div>Sandbox mode: use <b>4242 4242 4242 4242</b>, any future date and any CVC. <button type="button" class="linklike" data-action="fill-card">Fill test card</button></div></div>
    <label>Name on card<input name="name" required maxlength="80" value="${S.user.name}" autocomplete="cc-name"></label>
    <label>Card number<input name="number" inputmode="numeric" required placeholder="4242 4242 4242 4242" maxlength="23" autocomplete="cc-number"></label>
    <div class="row gap"><label class="grow">Expiry (MM/YY)<input name="exp" required placeholder="12/30" maxlength="5" autocomplete="cc-exp"></label><label class="grow">CVC<input name="cvc" inputmode="numeric" required maxlength="4" placeholder="123" autocomplete="cc-csc"></label></div>
    <button class="btn primary lg">${icon('card', 17)} Pay ${pkr(plan.price)} (test)</button></form>`.s });
};
actions['fill-card'] = () => { const f = $('[data-form="checkout"]'); f.number.value = '4242 4242 4242 4242'; f.exp.value = '12/34'; f.cvc.value = '123'; };
forms.checkout = async (f) => {
  const b = f.querySelector('button.primary'); b.disabled = true;
  try {
    const d = Object.fromEntries(new FormData(f));
    const r = await post('/subscribe', { plan: f.dataset.plan, card: { name: d.name, number: d.number, exp: d.exp, cvc: d.cvc } });
    closeModal(); await refreshSession(); refreshChrome(); toast(`Payment successful (ref ${r.payment.reference}). Welcome to ${r.user.plan}!`); go('/dashboard/settings');
  } catch (e) { toast(e.message, 'err'); b.disabled = false; }
};
document.addEventListener('input', (e) => {
  if (e.target.name === 'number' && e.target.closest('[data-form="checkout"]')) e.target.value = e.target.value.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
  if (e.target.name === 'exp' && e.target.closest('[data-form="checkout"]')) { let v = e.target.value.replace(/\D/g, '').slice(0, 4); if (v.length > 2) v = `${v.slice(0, 2)}/${v.slice(2)}`; e.target.value = v; }
});

// ───────── Auth
const emailField = (extra = '') => html`<label>Email<input type="email" name="email" inputmode="email" autocapitalize="none" spellcheck="false" required autocomplete="email" data-validate="email" ${raw(extra)}><small class="field-msg" data-for="email" aria-live="polite"></small></label>`;
export function login(ctx) {
  ctx.title = 'Log in';
  return html`<section class="auth"><form class="card form auth-card" data-form="login" data-next="${ctx.query.next || ''}" novalidate><h1>Welcome back</h1><p class="muted">Log in to your SmartCompare account.</p>
    ${emailField('autofocus')}
    <label>Password<div class="pw"><input type="password" name="password" required autocomplete="current-password"><button type="button" class="icon-btn" data-action="pw" aria-label="Show password">${icon('eye', 17)}</button></div><small class="field-msg" data-for="password"></small></label>
    <button class="btn primary lg">Log in</button><p class="muted center">New here? <a href="/signup">Create an account</a></p></form></section>`;
}
export function signup(ctx) {
  ctx.title = 'Sign up';
  return html`<section class="auth"><form class="card form auth-card" data-form="signup" novalidate><h1>Create your account</h1><p class="muted">Free forever. No card needed.</p>
    <label>Full name<input name="name" required minlength="2" maxlength="80" autocomplete="name" autofocus><small class="field-msg" data-for="name"></small></label>
    ${emailField()}
    <label>Password<div class="pw"><input type="password" name="password" required minlength="8" autocomplete="new-password" data-validate="password"><button type="button" class="icon-btn" data-action="pw" aria-label="Show password">${icon('eye', 17)}</button></div>
      <ul class="pw-rules" id="pw-rules"><li data-r="length">At least 8 characters</li><li data-r="letter">A letter</li><li data-r="number">A number</li></ul><small class="field-msg" data-for="password"></small></label>
    <button class="btn primary lg">Create account</button><p class="muted center">Already registered? <a href="/login">Log in</a></p></form></section>`;
}

// ── live field hints (same rules as the server: public/js/validators.js) ──
const msgEl = (input) => input.closest('form').querySelector(`.field-msg[data-for="${input.name}"]`);
export function showMsg(input, text, kind = 'bad', suggestion = '') {
  const m = msgEl(input); if (!m) return;
  m.className = `field-msg ${text ? kind : ''}`; m.textContent = text || '';
  if (suggestion) { const b = document.createElement('button'); b.type = 'button'; b.className = 'linklike'; b.dataset.action = 'use-suggestion'; b.dataset.value = suggestion; b.textContent = ` Use ${suggestion}`; m.appendChild(b); }
  input.classList.toggle('invalid', !!text && kind === 'bad'); input.setAttribute('aria-invalid', !!text && kind === 'bad');
}
export function validateEmailInput(input, final) {
  const r = checkEmailSyntax(input.value);
  if (!input.value.trim()) { showMsg(input, final ? 'Enter your email address.' : ''); return false; }
  if (r.ok) { showMsg(input, 'Email looks good ✓', 'ok'); return true; }
  if (final || r.suggestion || /@.+\./.test(input.value)) showMsg(input, r.error, 'bad', r.suggestion); else showMsg(input, '');
  return false;
}
actions['use-suggestion'] = (el) => { const i = el.closest('form').querySelector('[name="email"]'); i.value = el.dataset.value; validateEmailInput(i, true); i.focus(); };
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.matches?.('[data-validate="email"]')) validateEmailInput(t, false);
  if (t.matches?.('[data-validate="password"]') && $('#pw-rules')) { const r = checkPassword(t.value).rules; $('#pw-rules').querySelectorAll('li').forEach((li) => li.classList.toggle('ok', !!r[li.dataset.r])); }
});
document.addEventListener('focusout', (e) => { if (e.target.matches?.('[data-validate="email"]') && e.target.value.trim()) validateEmailInput(e.target, true); });
function serverFieldError(f, e) { const i = e.field && f.querySelector(`[name="${e.field}"]`); if (i) { showMsg(i, e.message, 'bad', e.suggestion); i.focus(); return true; } return false; }

actions.pw = (el) => { const i = el.parentElement.querySelector('input'); i.type = i.type === 'password' ? 'text' : 'password'; el.setAttribute('aria-label', i.type === 'password' ? 'Show password' : 'Hide password'); };
actions.demo = (el) => { const f = el.closest('form'); f.email.value = el.dataset.e; f.password.value = el.dataset.p; };
async function authDone(next) { await refreshSession(); refreshChrome(); const safe = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard'; go(safe); }
forms.login = async (f) => {
  const email = f.querySelector('[name="email"]'), pw = f.querySelector('[name="password"]');
  if (!validateEmailInput(email, true)) { email.focus(); return; }
  if (!pw.value) { showMsg(pw, 'Enter your password.'); pw.focus(); return; }
  const b = f.querySelector('button.primary'); b.disabled = true;
  try { const r = await post('/auth/login', Object.fromEntries(new FormData(f))); toast('Welcome back!'); await authDone(f.dataset.next || (r.user.role === 'admin' ? '/admin' : '')); }
  catch (e) { if (!serverFieldError(f, e)) toast(e.message, 'err'); b.disabled = false; }
};
forms.signup = async (f) => {
  const name = f.querySelector('[name="name"]'), email = f.querySelector('[name="email"]'), pw = f.querySelector('[name="password"]');
  if (name.value.trim().length < 2) { showMsg(name, 'Please enter your full name.'); name.focus(); return; }
  if (!validateEmailInput(email, true)) { email.focus(); return; }
  const pc = checkPassword(pw.value); if (!pc.ok) { showMsg(pw, pc.error); pw.focus(); return; }
  const b = f.querySelector('button.primary'); b.disabled = true;
  try { await post('/auth/signup', Object.fromEntries(new FormData(f))); toast('Account created — welcome!'); await authDone('/dashboard'); }
  catch (e) { if (!serverFieldError(f, e)) toast(e.message, 'err'); b.disabled = false; }
};
void get; void raw;
