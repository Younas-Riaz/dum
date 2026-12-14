import { loadCatalog, card } from '../catalog.js';
import { requireUser, publicUser } from '../auth.js';
import { planOf, PLANS } from '../plans.js';
import { toPKR } from '../fx.js';
import { HttpError, str, int, num, rateLimit, now } from '../util.js';
import { checkEmailSyntax } from '../email.js';
import crypto from 'node:crypto';

const luhn = (n) => { let s = 0, alt = false; for (let i = n.length - 1; i >= 0; i--) { let d = +n[i]; if (alt) { d *= 2; if (d > 9) d -= 9; } s += d; alt = !alt; } return s % 10 === 0; };
const day = (d) => new Date(d).toISOString().slice(0, 10);
const lastDays = (n) => Array.from({ length: n }, (_, i) => day(Date.now() - (n - 1 - i) * 86400000));

export default function reg(route) {
  // ───── dashboard
  route('GET', '/me/dashboard', async (c) => {
    requireUser(c);
    const u = c.user.id;
    const [favs, track, notes, hist, comps, cat] = await Promise.all([
      c.db.list('favorites', { user_id: u }), c.db.list('tracking', { user_id: u }), c.db.list('notifications', { user_id: u }),
      c.db.list('history', { user_id: u }), c.db.list('comparisons', { user_id: u }), loadCatalog(c.db),
    ]);
    const days = lastDays(7);
    const perDay = Object.fromEntries(days.map((d) => [d, 0]));
    hist.forEach((h) => { const d = day(h.created_at); if (d in perDay) perDay[d]++; });
    return {
      user: publicUser(c.user), plan: planOf(c.user.plan).name,
      counts: { favorites: favs.length, tracking: track.filter((t) => t.is_active).length, unread: notes.filter((n) => !n.is_read).length, searches: hist.length, comparisons: comps.length },
      activity: days.map((d) => ({ d, n: perDay[d] })),
      recent_searches: hist.slice(-6).reverse(),
      favorites: favs.slice(-4).reverse().map((f) => cat.products.find((p) => p.id === f.product_id)).filter(Boolean).map((p) => card(p, cat.catMap)),
    };
  });

  // ───── favorites
  route('GET', '/favorites', async (c) => {
    requireUser(c);
    const [favs, cat] = await Promise.all([c.db.list('favorites', { user_id: c.user.id }, { desc: true }), loadCatalog(c.db)]);
    return { items: favs.map((f) => cat.products.find((p) => p.id === f.product_id)).filter(Boolean).map((p) => card(p, cat.catMap)) };
  });
  route('POST', '/favorites', async (c) => {
    requireUser(c);
    const pid = int((await c.body()).product_id, 0);
    if (!(await c.db.get('products', pid))) throw new HttpError(404, 'Product not found.');
    const ex = (await c.db.list('favorites', { user_id: c.user.id, product_id: pid }))[0];
    if (ex) { await c.db.remove('favorites', ex.id); return { favorite: false }; }
    await c.db.insert('favorites', { user_id: c.user.id, product_id: pid });
    return { favorite: true };
  });

  // ───── price tracking (also evaluates alerts)
  route('GET', '/tracking', async (c) => {
    requireUser(c);
    const [rows, cat] = await Promise.all([c.db.list('tracking', { user_id: c.user.id }, { desc: true }), loadCatalog(c.db, { all: true })]);
    const items = [];
    for (const t of rows) {
      const p = cat.products.find((x) => x.id === t.product_id); if (!p) continue;
      const cd = card(p, cat.catMap);
      const reached = !!t.target_price && cd.lowest_pkr <= t.target_price;
      if (reached && !t.notified && t.is_active) {
        await c.db.update('tracking', t.id, { notified: true });
        await c.db.insert('notifications', { user_id: c.user.id, type: 'price_drop', title: 'Target price reached!', message: `${p.name} is now PKR ${cd.lowest_pkr.toLocaleString('en-US')} on ${cd.best_store} (your target: PKR ${t.target_price.toLocaleString('en-US')}).`, link: `/product/${p.id}`, is_read: false });
      }
      items.push({ id: t.id, target_price: t.target_price, is_active: t.is_active, product: cd, reached });
    }
    const limit = planOf(c.user.plan).tracking;
    return { items, limit: limit === Infinity ? null : limit };
  });
  route('POST', '/tracking', async (c) => {
    requireUser(c);
    const b = await c.body();
    const pid = int(b.product_id, 0), target = num(b.target_price);
    const p = await c.db.get('products', pid);
    if (!p) throw new HttpError(404, 'Product not found.');
    if (!target || target <= 0) throw new HttpError(400, 'Enter a target price greater than 0.');
    const mine = await c.db.list('tracking', { user_id: c.user.id });
    const ex = mine.find((t) => t.product_id === pid);
    if (ex) return { item: await c.db.update('tracking', ex.id, { target_price: Math.round(target), notified: false, is_active: true }) };
    const limit = planOf(c.user.plan).tracking;
    if (mine.length >= limit) throw new HttpError(403, `Your ${planOf(c.user.plan).name} plan allows ${limit} price alerts. Remove one or upgrade your plan.`);
    return { item: await c.db.insert('tracking', { user_id: c.user.id, product_id: pid, target_price: Math.round(target), is_active: true, notified: false }) };
  });
  route('DELETE', '/tracking/:id', async (c) => {
    requireUser(c);
    const t = await c.db.get('tracking', c.params.id);
    if (!t || t.user_id !== c.user.id) throw new HttpError(404, 'Alert not found.');
    await c.db.remove('tracking', t.id); return { ok: true };
  });

  // ───── notifications
  route('GET', '/notifications', async (c) => {
    requireUser(c);
    const items = await c.db.list('notifications', { user_id: c.user.id }, { desc: true, limit: 100 });
    return { items, unread: items.filter((n) => !n.is_read).length };
  });
  route('POST', '/notifications/read-all', async (c) => {
    requireUser(c);
    for (const n of await c.db.list('notifications', { user_id: c.user.id, is_read: false })) await c.db.update('notifications', n.id, { is_read: true });
    return { ok: true };
  });
  route('POST', '/notifications/:id/read', async (c) => {
    requireUser(c);
    const n = await c.db.get('notifications', c.params.id);
    if (!n || n.user_id !== c.user.id) throw new HttpError(404, 'Notification not found.');
    await c.db.update('notifications', n.id, { is_read: true }); return { ok: true };
  });
  route('DELETE', '/notifications/:id', async (c) => {
    requireUser(c);
    const n = await c.db.get('notifications', c.params.id);
    if (!n || n.user_id !== c.user.id) throw new HttpError(404, 'Notification not found.');
    await c.db.remove('notifications', n.id); return { ok: true };
  });

  // ───── search history
  route('GET', '/history', async (c) => { requireUser(c); return { items: await c.db.list('history', { user_id: c.user.id }, { desc: true, limit: 100 }) }; });
  route('DELETE', '/history', async (c) => { requireUser(c); await c.db.removeWhere('history', { user_id: c.user.id }); return { ok: true }; });
  route('DELETE', '/history/:id', async (c) => {
    requireUser(c);
    const h = await c.db.get('history', c.params.id);
    if (!h || h.user_id !== c.user.id) throw new HttpError(404, 'Not found.');
    await c.db.remove('history', h.id); return { ok: true };
  });

  // ───── contact form (public)
  route('POST', '/contact', async (c) => {
    rateLimit(`contact:${c.ip}`, 5, 3600_000);
    const b = await c.body();
    const name = str(b.name, 100), email = str(b.email, 150).toLowerCase(), subject = str(b.subject, 200), message = str(b.message, 3000);
    if (name.length < 2) throw new HttpError(400, 'Please enter your name.');
    const em = checkEmailSyntax(email);
    if (!em.ok) throw new HttpError(400, em.error, { field: 'email', suggestion: em.suggestion });
    if (message.length < 10) throw new HttpError(400, 'Please write a message of at least 10 characters.');
    await c.db.insert('contacts', { name, email, subject: subject || 'General enquiry', message, status: 'unread' });
    return { ok: true };
  });

  // ───── subscriptions & payments (SANDBOX - no real money moves)
  route('POST', '/subscribe', async (c) => {
    requireUser(c);
    rateLimit(`pay:${c.user.id}`, 10, 3600_000);
    const b = await c.body();
    const plan = PLANS.find((p) => p.id === b.plan);
    if (!plan) throw new HttpError(400, 'Unknown plan.');
    const u = c.user;
    for (const s of await c.db.list('subscriptions', { user_id: u.id, status: 'active' })) await c.db.update('subscriptions', s.id, { status: 'cancelled' });
    if (plan.price === 0) {
      const user = await c.db.update('users', u.id, { plan: 'free' });
      return { user: publicUser(user), payment: null };
    }
    const card = b.card || {};
    const number = String(card.number || '').replace(/\D/g, ''), cvc = String(card.cvc || '').replace(/\D/g, '');
    const [mm, yy] = String(card.exp || '').split('/').map((x) => parseInt(x, 10));
    const name = str(card.name, 80);
    if (name.length < 2) throw new HttpError(400, 'Enter the name on the card.');
    if (number.length < 13 || number.length > 19 || !luhn(number)) throw new HttpError(400, 'That card number is not valid. For testing use 4242 4242 4242 4242.');
    const year = yy < 100 ? 2000 + yy : yy;
    if (!(mm >= 1 && mm <= 12) || !year || new Date(year, mm, 1) <= new Date()) throw new HttpError(400, 'Card expiry must be a future date (MM/YY).');
    if (cvc.length < 3 || cvc.length > 4) throw new HttpError(400, 'Enter the 3-4 digit security code.');
    const base = { user_id: u.id, amount: plan.price, currency: 'PKR', method: `card ****${number.slice(-4)}`, gateway: 'sandbox', is_test: true, reference: `TEST-${crypto.randomBytes(4).toString('hex').toUpperCase()}` };
    if (number === '4000000000000002') {                                          // classic "declined" test card
      await c.db.insert('payments', { ...base, status: 'failed' });
      throw new HttpError(402, 'Card declined (sandbox test card). Try 4242 4242 4242 4242.');
    }
    const sub = await c.db.insert('subscriptions', { user_id: u.id, plan: plan.id, status: 'active', price: plan.price, currency: 'PKR', started_at: now(), expires_at: new Date(Date.now() + 30 * 86400000).toISOString() });
    const payment = await c.db.insert('payments', { ...base, subscription_id: sub.id, status: 'completed' });
    const user = await c.db.update('users', u.id, { plan: plan.id });
    await c.db.insert('notifications', { user_id: u.id, type: 'payment', title: `Welcome to ${plan.name}!`, message: `Payment of PKR ${plan.price.toLocaleString('en-US')} received (sandbox). Reference ${base.reference}.`, link: '/dashboard/settings', is_read: false });
    return { user: publicUser(user), payment };
  });

  route('GET', '/payments', async (c) => { requireUser(c); return { items: await c.db.list('payments', { user_id: c.user.id }, { desc: true }) }; });
}
