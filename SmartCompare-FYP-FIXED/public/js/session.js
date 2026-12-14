import { S } from './core.js';
import { get } from './api.js';
export async function refreshSession() {
  try { const d = await get('/auth/me'); S.user = d.user; S.favs = new Set(d.favorites || []); S.unread = d.unread || 0; }
  catch { S.user = null; S.favs = new Set(); S.unread = 0; }
}
