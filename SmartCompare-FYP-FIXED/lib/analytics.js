// Small analytics writer. Every row is about THIS site's usage, never global data.
export async function track(db, type, key = '', label = '', meta = {}, { user_id = null, session_id = '' } = {}) {
  if (!db || !type) return;
  try {
    await db.insert('analytics', {
      type: String(type).slice(0, 40), key: String(key || '').slice(0, 200), label: String(label || '').slice(0, 200),
      meta: meta && typeof meta === 'object' ? meta : {}, user_id: user_id ?? null, session_id: String(session_id || '').slice(0, 60),
    });
  } catch { /* analytics must never break a request */ }
}

export const day = (v) => new Date(v).toISOString().slice(0, 10);
export const timeOf = (v) => { const t = new Date(v).getTime(); return Number.isFinite(t) ? t : 0; };
export const normKey = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

export function lastDays(n) {
  return Array.from({ length: n }, (_, i) => day(Date.now() - (n - 1 - i) * 86400000));
}
