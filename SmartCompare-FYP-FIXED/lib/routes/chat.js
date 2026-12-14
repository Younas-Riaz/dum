import { loadCatalog } from '../catalog.js';
import { respond } from '../nlp.js';
import { track } from '../analytics.js';
import { HttpError, str, rateLimit } from '../util.js';

export default function reg(route) {
  route('POST', '/chat', async (c) => {
    rateLimit(`chat:${c.ip}`, 40, 60_000);
    const b = await c.body();
    const message = str(b.message, 500);
    if (!message) throw new HttpError(400, 'Please type a message.');
    const session = str(b.session, 60).replace(/[^\w-]/g, '') || 'anon';
    const [catalog, knowledge] = await Promise.all([loadCatalog(c.db), c.db.list('albert')]);
    const history = (Array.isArray(b.history) ? b.history : []).slice(-8).map((h) => ({ role: h.role === 'bot' ? 'bot' : 'user', text: str(h.text, 600) }));
    const ctx = b.ctx && typeof b.ctx === 'object' ? { products: (b.ctx.products || []).map(Number).filter(Number.isFinite).slice(0, 4), category: str(b.ctx.category, 40) || undefined, budget: Number(b.ctx.budget) || undefined, offset: Number(b.ctx.offset) || undefined } : {};
    const r = await respond({ message, history, ctx, db: catalog, tz: str(b.tz, 60), store: c.db, knowledge });
    const uid = c.user?.id ?? null;
    await c.db.insert('chat', { session_id: session, user_id: uid, role: 'user', message, intent: r.intent, source: r.source });
    await c.db.insert('chat', { session_id: session, user_id: uid, role: 'bot', message: r.reply.slice(0, 1500), intent: r.intent, source: r.source });
    await track(c.db, r.source === 'albert' ? 'albert_answer' : 'chat', r.intent, message, { source: r.source, lang: r.lang, cards: (r.cards || []).length }, { user_id: uid, session_id: session });
    return r;
  });
}
