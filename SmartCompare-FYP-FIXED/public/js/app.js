// SmartCompare SPA bootstrap
import { $, S, actions, forms, toast, html, icon } from './core.js';
import { get } from './api.js';
import { route, render, go, onAfterRender } from './router.js';
import { initShell, renderTopbar, renderFooter } from './shell.js';
import { refreshSession } from './session.js';
import { initChat } from './chatbot.js';
import home from './views/home.js';
import compare from './views/compare.js';
import { products, productDetail } from './views/products.js';
import { about, contact, pricing, login, signup } from './views/pages.js';
import * as dash from './views/dashboard.js';
import * as admin from './views/admin.js';

route('/', home);
route('/products', products);
route('/product/:id', productDetail);
route('/compare', compare);
route('/about', about); route('/contact', contact); route('/pricing', pricing);
route('/login', login, { guest: true }); route('/signup', signup, { guest: true });
route('/dashboard', dash.overview, { auth: true });
route('/dashboard/favorites', dash.favorites, { auth: true });
route('/dashboard/comparisons', dash.comparisons, { auth: true });
route('/dashboard/tracking', dash.tracking, { auth: true });
route('/dashboard/history', dash.history, { auth: true });
route('/dashboard/notifications', dash.notifications, { auth: true });
route('/dashboard/settings', dash.settings, { auth: true });
route('/admin', admin.overview, { admin: true });
route('/admin/trends', admin.trends, { admin: true });
route('/admin/most-searched', admin.mostSearched, { admin: true });
route('/admin/logs', admin.logs, { admin: true });
route('/admin/activity', admin.activity, { admin: true });
route('/admin/chatbot-alerts', admin.chatbotAlerts, { admin: true });
route('/admin/products', admin.products, { admin: true });
route('/admin/categories', admin.categories, { admin: true });
route('/admin/users', admin.users, { admin: true });
route('/admin/messages', admin.messages, { admin: true });
route('/admin/payments', admin.payments, { admin: true });
route('/admin/chatbot-logs', admin.chatLogs, { admin: true });
route('/admin/api-keys', admin.apiKeys, { admin: true });
route('/admin/database', admin.database, { admin: true });

// keep nav highlight + close menus after every navigation
onAfterRender(() => { renderTopbar(); renderFooter(); $('#drawer')?.classList.remove('open'); });

// ── global event delegation ──
document.addEventListener('click', async (e) => {
  const a = e.target.closest('a[href]');
  if (a && !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && !a.target && !a.hasAttribute('download')) {
    const u = new URL(a.href, location.href);
    if (u.origin === location.origin && !u.pathname.startsWith('/api')) {
      if (!a.dataset.action) { e.preventDefault(); go(u.pathname + u.search + u.hash); return; }
      setTimeout(() => go(u.pathname + u.search + u.hash), 0);       // action links (e.g. notification "Open"): run action, then navigate
      e.preventDefault(); const h = actions[a.dataset.action]; if (h) { try { await h(a, e); } catch { /* ignore */ } } return;
    }
  }
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const h = actions[el.dataset.action];
  if (!h) return;
  try { await h(el, e); } catch (err) { if (err?.name !== 'AbortError') toast(err.message || 'Something went wrong', 'err'); }
});
document.addEventListener('submit', async (e) => {
  const f = e.target.closest('[data-form]'); if (!f) return;
  e.preventDefault();
  const h = forms[f.dataset.form]; if (!h) return;
  try { await h(f, e); } catch (err) { toast(err.message || 'Something went wrong', 'err'); }
});
window.addEventListener('popstate', () => render());
window.addEventListener('unhandledrejection', (e) => { if (e.reason?.name !== 'AbortError') console.warn('Unhandled:', e.reason); });

(async function boot() {
  initShell();
  const [, meta] = await Promise.all([refreshSession(), get('/meta').catch(() => null)]);
  S.meta = meta;
  renderTopbar(); renderFooter(); initChat();
  await render();
  $('#boot')?.remove();
  if (meta && !meta.features.persistent) {
    const b = document.createElement('div'); b.className = 'demo-banner';
    b.innerHTML = '<span>Demo mode: data resets because no <code>DATABASE_URL</code> is set.</span><button aria-label="Dismiss">×</button>';
    b.querySelector('button').onclick = () => b.remove(); $('#scroller').prepend(b);
  }
})();
void html; void icon;
