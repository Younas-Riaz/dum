import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { HttpError, parseCookies, cookie, isHttps } from './util.js';

const scrypt = promisify(crypto.scrypt);
const COOKIE = 'sc_token';
const TTL = 7 * 24 * 3600; // seconds

export function authSecret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  // Safe fallback so the app never crashes; set AUTH_SECRET in production!
  return crypto.createHash('sha256').update('smartcompare-fallback:' + (process.env.DATABASE_URL || 'local')).digest('hex');
}

export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const h = await scrypt(pw, salt, 64);
  return `scrypt$${salt}$${h.toString('hex')}`;
}

export async function verifyPassword(pw, stored) {
  try {
    const [alg, salt, hex] = String(stored).split('$');
    if (alg !== 'scrypt') return false;
    const calc = await scrypt(pw, salt, 64);
    const want = Buffer.from(hex, 'hex');
    return want.length === calc.length && crypto.timingSafeEqual(want, calc);
  } catch { return false; }
}

const b64 = (b) => Buffer.from(b).toString('base64url');
const sign = (data) => crypto.createHmac('sha256', authSecret()).update(data).digest('base64url');

export function makeToken(uid) {
  const body = b64(JSON.stringify({ uid, exp: Math.floor(Date.now() / 1000) + TTL }));
  return `${body}.${sign(body)}`;
}

export function readToken(token) {
  try {
    const [body, sig] = String(token).split('.');
    if (!body || !sig) return null;
    const good = sign(body);
    if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return p.exp > Date.now() / 1000 ? p : null;
  } catch { return null; }
}

export function setAuthCookie(res, req, uid) {
  res.setHeader('Set-Cookie', cookie(COOKIE, makeToken(uid), { maxAge: TTL, secure: isHttps(req) }));
}
export function clearAuthCookie(res, req) {
  res.setHeader('Set-Cookie', cookie(COOKIE, '', { maxAge: 0, secure: isHttps(req) }));
}

export async function currentUser(req, db) {
  const t = readToken(parseCookies(req)[COOKIE]);
  if (!t) return null;
  const u = await db.get('users', t.uid);
  return u && u.is_active ? u : null;
}

export const publicUser = (u) => u && ({
  id: u.id, name: u.name, email: u.email, role: u.role, plan: u.plan, avatar: u.avatar || null,
  created_at: u.created_at, last_login: u.last_login || null,
});

export function requireUser(ctx) { if (!ctx.user) throw new HttpError(401, 'Please log in to continue.'); return ctx.user; }
export function requireAdmin(ctx) {
  requireUser(ctx);
  if (ctx.user.role !== 'admin') throw new HttpError(403, 'Admin access required.');
  return ctx.user;
}
