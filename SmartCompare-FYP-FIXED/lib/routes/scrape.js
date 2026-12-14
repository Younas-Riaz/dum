// Public web-store scraping routes (real public pages only, no API keys).
import { scrapeSearch, SCRAPERS, SOURCE_IDS } from '../scrapers/index.js';
import { groupScraped } from '../matching.js';
import { scoreOffers } from '../score.js';
import { liveToComparable } from '../providers/index.js';
import { requireAdmin } from '../auth.js';
import { track } from '../analytics.js';
import { HttpError, rateLimit, str, int, now } from '../util.js';

const idsOf = (v) => { const l = String(v || '').split(',').filter((p) => SOURCE_IDS.includes(p)); return l.length ? l : SOURCE_IDS; };

export default function reg(route) {
  route('GET', '/scrape/status', async (c) => {
    const health = await c.db.list('sourceStatus');
    return {
      sources: SOURCE_IDS.map((id) => {
        const h = health.find((x) => x.source === id);
        return { id, name: SCRAPERS[id].meta.name, mode: SCRAPERS[id].meta.mode, ok: h ? h.ok : null, successes: h?.successes || 0, failures: h?.failures || 0, last_check: h?.last_check || null, last_success: h?.last_success || null, last_error: h?.last_error || '' };
      }),
      cached: true,
    };
  });

  // Public HTML scraping search. Returns real scraped products only.
  route('GET', '/scrape/search', async (c) => {
    rateLimit(`scrape:${c.ip}`, 20, 60_000);
    const q = str(c.query.q, 120);
    if (q.length < 2) throw new HttpError(400, 'Type at least 2 characters to search.');
    const platforms = idsOf(c.query.platforms);
    const r = await scrapeSearch(q, platforms, { db: c.db });
    const groups = groupScraped(r.offers)
      .map((g) => { const comp = liveToComparable(g); comp.offers = scoreOffers(comp.offers); comp.fingerprint = g.fingerprint; return comp; })
      .sort((a, b) => b.offers.length - a.offers.length || (a.offers[0]?.price_pkr || 0) - (b.offers[0]?.price_pkr || 0));
    await c.db.insert('history', { user_id: c.user?.id ?? null, query: q, results: r.offers.length, kind: 'scrape' });
    await track(c.db, 'scrape_search', q, `${r.offers.length} offers`, { groups: groups.length, platforms }, { user_id: c.user?.id ?? null, session_id: str(c.query.session, 60) });
    return { query: q, groups, notes: r.notes, sources: r.sources, total_offers: r.offers.length, scraped: true, cached: !!r.cached, duration_ms: r.duration_ms };
  });

  // ── admin: scraping logs + source health
  route('GET', '/admin/scrape-logs', async (c) => {
    requireAdmin(c);
    const per = 30;
    const q = String(c.query.q || '').trim().toLowerCase();
    const source = String(c.query.source || '').slice(0, 40);
    const status = String(c.query.status || '').slice(0, 20);
    const all = await c.db.list('scrapeLogs', null, { desc: true, limit: 2000 });
    const filtered = all.filter((l) => (!source || l.source === source) && (!status || l.status === status) && (!q || `${l.source} ${l.query} ${l.error} ${l.url}`.toLowerCase().includes(q)));
    const pages = Math.max(1, Math.ceil(filtered.length / per));
    const page = Math.min(pages, Math.max(1, int(c.query.page, 1)));
    const ok = all.filter((l) => l.status === 'ok').length, failed = all.filter((l) => l.status === 'failed').length;
    return {
      items: filtered.slice((page - 1) * per, page * per), total: filtered.length, page, pages,
      sources: [...new Set(all.map((l) => l.source))].sort(), statuses: [...new Set(all.map((l) => l.status))].sort(),
      stats: { total: all.length, ok, failed, empty: all.filter((l) => l.status === 'empty').length, success_rate: all.length ? Math.round((ok / all.length) * 100) : 0, items: all.reduce((s, l) => s + (Number(l.items) || 0), 0) },
    };
  });
  route('DELETE', '/admin/scrape-logs', async (c) => {
    requireAdmin(c);
    await c.db.removeWhere('scrapeLogs', {});
    await c.db.insert('logs', { admin_id: c.user.id, admin_name: c.user.name, action: 'clear scrape logs', details: '', ip: c.ip });
    return { ok: true };
  });
  route('GET', '/admin/source-status', async (c) => {
    requireAdmin(c);
    return { items: await c.db.list('sourceStatus'), at: now() };
  });
  route('DELETE', '/admin/source-status', async (c) => {
    requireAdmin(c);
    await c.db.removeWhere('sourceStatus', {});
    return { ok: true };
  });
}
