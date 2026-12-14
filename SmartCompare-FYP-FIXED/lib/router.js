// Tiny router shared by the Vercel function (api/index.js) and the local dev server (dev-server.js)
import { getDB } from './db.js';
import { refreshSettings } from './settings.js';
import { SCHEMA_VERSION } from './schema.js';
import { currentUser } from './auth.js';
import { HttpError, json, readJson, clientIp } from './util.js';
import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import liveRoutes from './routes/live.js';
import userRoutes from './routes/user.js';
import adminRoutes from './routes/admin.js';
import scrapeRoutes from './routes/scrape.js';
import chatRoutes from './routes/chat.js';
import systemRoutes from './routes/system.js';

const routes = [];
const route = (method, pattern, handler) => {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, re, keys, handler });
};
[authRoutes, catalogRoutes, liveRoutes, userRoutes, adminRoutes, systemRoutes, chatRoutes, scrapeRoutes].forEach((r) => r(route));

const safe = (m) => String(m || '').replace(/postgres(ql)?:\/\/\S+/gi, '[hidden]').slice(0, 240);

export async function handle(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost');
    let path = url.pathname.replace(/^\/api(?=\/|$)/, '').replace(/\/+$/, '') || '/';
    const method = req.method.toUpperCase();
    if (method === 'OPTIONS') { res.statusCode = 204; return res.end(); }

    // CSRF defence: every state-changing call must carry our custom header (browsers can't send it cross-site without CORS)
    if (!['GET', 'HEAD'].includes(method) && String(req.headers['x-requested-with'] || '') !== 'SmartCompare')
      throw new HttpError(403, 'Missing X-Requested-With header.');

    if (path === '/health') {                                       // works even when the database is broken, so problems are visible
      try { const db = await getDB(); await refreshSettings(db).catch(() => {}); return json(res, 200, { ok: true, db: db.mode, persistent: db.persistent, schema: SCHEMA_VERSION, time: new Date().toISOString() }); }
      catch (e) { return json(res, 503, { ok: false, db: 'error', error: safe(e.message), hint: 'Set DATABASE_URL (Vercel → Storage → Neon), then redeploy.' }); }
    }

    let hit = null, params = {};
    for (const r of routes) {
      if (r.method !== method) continue;
      const m = path.match(r.re);
      if (m) { hit = r; r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); }); break; }
    }
    if (!hit) {
      const other = routes.some((r) => r.re.test(path));
      throw new HttpError(other ? 405 : 404, other ? 'Method not allowed' : `No such API endpoint: ${path}`);
    }

    let db;
    try { db = await getDB(); }
    catch (e) { console.error('DB error:', e.message); throw new HttpError(503, `Database is not reachable: ${safe(e.message)}`); }
    await refreshSettings(db).catch(() => {});

    let cached;
    const c = {
      req, res, method, path, params, db, ip: clientIp(req),
      query: Object.fromEntries(url.searchParams), user: await currentUser(req, db),
      body: async () => (cached ??= await readJson(req)),
    };
    const out = await hit.handler(c);
    if (out !== undefined && !res.writableEnded) json(res, 200, out);
  } catch (e) {
    if (res.writableEnded) return;
    if (e instanceof HttpError) return json(res, e.status, { error: e.message, ...(e.extra || {}) });
    console.error('API error:', e);
    json(res, 500, { error: 'Something went wrong on the server. Please try again.' });
  }
}
