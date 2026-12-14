// Admin: API keys (stored encrypted), database status, backup export, sample data
import { requireAdmin, verifyPassword } from '../auth.js';
import { describeSettings, GROUPS, saveSettings, cfg } from '../settings.js';
import { PROVIDERS, status as storeStatus } from '../providers/index.js';
import { activeProvider, visionEnabled, ping as aiPing } from '../llm.js';
import { SCHEMA_VERSION } from '../schema.js';
import { DEFAULT_ADMIN } from '../seed.js';
import { loadDemoProducts } from '../demo-data.js';
import { dbUrl } from '../db.js';
import { HttpError, rateLimit } from '../util.js';

const log = (c, action, details = '') => c.db.insert('logs', { admin_id: c.user.id, admin_name: c.user.name, action, details: String(details).slice(0, 300), ip: c.ip });

export default function reg(route) {
  route('GET', '/admin/settings', async (c) => {
    requireAdmin(c);
    return { groups: GROUPS, items: describeSettings(), ai: { active: activeProvider(), vision: visionEnabled() }, stores: storeStatus() };
  });

  route('POST', '/admin/settings', async (c) => {
    requireAdmin(c);
    const b = await c.body();
    const values = b.values && typeof b.values === 'object' ? b.values : {};
    const changed = await saveSettings(c.db, values);
    await log(c, 'update API keys', `${changed} setting(s) changed`);
    return { changed, items: describeSettings(), ai: { active: activeProvider(), vision: visionEnabled() }, stores: storeStatus() };
  });

  route('POST', '/admin/settings/test', async (c) => {
    requireAdmin(c);
    rateLimit(`settest:${c.user.id}`, 20, 60_000);
    const target = String((await c.body()).target || '');
    try {
      if (target === 'ai') { if (!activeProvider()) throw new Error('No AI key is saved yet.'); return { ok: true, message: `${activeProvider()} answered: ${(await aiPing()).slice(0, 60)}` }; }
      const P = PROVIDERS[target];
      if (!P) throw new HttpError(400, 'Unknown test target.');
      if (!P.meta.configured()) throw new Error('Keys are not saved yet.');
      return { ok: true, message: await P.ping() };
    } catch (e) { return { ok: false, message: String(e.message || e).slice(0, 300) }; }
  });

  route('GET', '/admin/system', async (c) => {
    requireAdmin(c);
    const tables = await c.db.tableCounts();
    const defaultPw = await verifyPassword(DEFAULT_ADMIN.password, c.user.password);
    return {
      database: { mode: c.db.mode, persistent: c.db.persistent, schema_version: SCHEMA_VERSION, url_configured: !!dbUrl(), tables, total_rows: tables.reduce((s, t) => s + t.rows, 0) },
      runtime: { node: process.version, vercel: !!process.env.VERCEL, region: process.env.VERCEL_REGION || '' },
      checks: [
        { id: 'database', ok: c.db.persistent, text: c.db.persistent ? `Connected to ${c.db.mode === 'postgres' ? 'PostgreSQL' : 'a local SQLite file'} — data is saved permanently.` : 'Demo mode: no DATABASE_URL, data is lost on restart. Vercel → Storage → Create Neon database.' },
        { id: 'auth_secret', ok: !!process.env.AUTH_SECRET, text: process.env.AUTH_SECRET ? 'AUTH_SECRET is set (login cookies and saved API keys are protected).' : 'AUTH_SECRET is not set. Add it in Vercel → Environment Variables.' },
        { id: 'admin_password', ok: !defaultPw, text: defaultPw ? 'The admin account still uses the default password. Change it in Dashboard → Settings.' : 'Admin password has been changed.' },
        { id: 'ai', ok: !!activeProvider(), text: activeProvider() ? `AI chatbot is on (${activeProvider()}).` : 'AI is off: add a free Gemini key in Admin → API Keys so Albert AI can answer any question.' },
        ...['amazon', 'ebay', 'etsy'].map((id) => ({ id, ok: PROVIDERS[id].meta.configured(), text: PROVIDERS[id].meta.configured() ? `${PROVIDERS[id].meta.name} live API prices are on.` : `${PROVIDERS[id].meta.name} keys not added yet (optional — public-page search is active, subject to robots.txt).` })),
      ],
    };
  });

  route('GET', '/admin/export', async (c) => {
    requireAdmin(c);
    c.res.setHeader('Content-Disposition', `attachment; filename="smartcompare-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    await log(c, 'export backup');
    return c.db.exportAll();
  });

  route('POST', '/admin/demo-products', async (c) => {
    requireAdmin(c);
    const added = await loadDemoProducts(c.db);
    await log(c, 'load sample products', `${added} added`);
    return { added };
  });
}
void cfg;
