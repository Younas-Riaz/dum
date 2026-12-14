// History-API router (clean URLs; vercel.json rewrites unknown paths to index.html)
import { $, S, html, esc, icon } from './core.js';
import { spinner } from './components.js';

const table = [];
let token = 0;
export function route(pattern, view, opts = {}) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  table.push({ re, keys, view, opts });
}
export const go = (to, { replace = false } = {}) => { history[replace ? 'replaceState' : 'pushState']({}, '', to); return render(); };
export const currentPath = () => location.pathname.replace(/\/+$/, '') || '/';

let afterRender = () => {};
export const onAfterRender = (fn) => { afterRender = fn; };

export async function render() {
  const url = new URL(location.href), path = currentPath();
  const view = $('#view');
  let hit = null; const params = {};
  for (const r of table) { const m = path.match(r.re); if (m) { hit = r; r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); }); break; } }
  const my = ++token;
  const ctx = { path, params, query: Object.fromEntries(url.searchParams), mounts: [], title: '' };

  if (hit?.opts.auth && !S.user) return go(`/login?next=${encodeURIComponent(path + url.search)}`, { replace: true });
  if (hit?.opts.admin && S.user?.role !== 'admin') return go(S.user ? '/dashboard' : `/login?next=${encodeURIComponent(path)}`, { replace: true });
  if (hit?.opts.guest && S.user) return go(ctx.query.next && ctx.query.next.startsWith('/') ? ctx.query.next : '/dashboard', { replace: true });

  const slow = setTimeout(() => { if (my === token) view.innerHTML = spinner().s; }, 180);
  try {
    const out = hit ? await hit.view(ctx) : notFound();
    if (my !== token) return;
    view.innerHTML = String(out);
    document.title = `${ctx.title ? ctx.title + ' · ' : ''}SmartCompare`;
    ctx.mounts.forEach((fn) => fn(view));
  } catch (e) {
    if (my !== token) return;
    if (e.status === 401 && hit?.opts.auth) { S.user = null; afterRender(path); return go(`/login?next=${encodeURIComponent(path)}`, { replace: true }); }
    view.innerHTML = html`<section class="wrap narrow"><div class="empty">${icon('alert', 40)}<h3>${e.status === 404 ? 'Not found' : 'Something went wrong'}</h3><p>${e.message}</p><div class="row gap center"><button class="btn primary" data-action="reload">Try again</button><a class="btn ghost" href="/">Go home</a></div></div></section>`.s;
    document.title = 'Error · SmartCompare';
  } finally { clearTimeout(slow); }
  $('#scroller').scrollTo({ top: 0 });
  afterRender(path);
  view.focus({ preventScroll: true });
}

export const notFound = () => html`<section class="wrap narrow"><div class="empty"><div class="big404">404</div><h3>This page doesn't exist</h3><p>The link may be broken or the page was moved.</p><div class="row gap center"><a class="btn primary" href="/">Go home</a><a class="btn ghost" href="/products">Browse products</a></div></div></section>`;
void esc;
