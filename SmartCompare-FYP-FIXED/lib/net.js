// SSRF-safe fetching for user-supplied URLs
import dns from 'node:dns/promises';
import net from 'node:net';
import { HttpError } from './util.js';

const UA = 'Mozilla/5.0 (compatible; SmartCompareBot/3.0; +https://smartcompare.app/bot)';

export function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (net.isIPv6(ip)) {
    const l = ip.toLowerCase();
    return l === '::1' || l === '::' || l.startsWith('fc') || l.startsWith('fd') || l.startsWith('fe80') || l.startsWith('::ffff:');
  }
  return true;
}

export async function assertPublicUrl(raw) {
  let url;
  try { url = new URL(raw); } catch { throw new HttpError(400, 'That does not look like a valid link.'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new HttpError(400, 'Only http/https links are supported.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) throw new HttpError(400, 'Private addresses are not allowed.');
  if (net.isIP(host)) { if (isPrivateIp(host)) throw new HttpError(400, 'Private addresses are not allowed.'); return url; }
  try {
    const addrs = await dns.lookup(host, { all: true });
    if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new HttpError(400, 'Private addresses are not allowed.');
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, 'Could not resolve that website.');
  }
  return url;
}

async function readCapped(res, maxBytes) {
  const reader = res.body?.getReader?.();
  if (!reader) return await res.text();
  const chunks = []; let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    chunks.push(value);
    if (size > maxBytes) { try { await reader.cancel(); } catch { /* ignore */ } break; }
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

/** Fetch a public web page / JSON file safely. Returns { status, text, url } */
export async function fetchPublic(rawUrl, { headers = {}, timeout = 8000, maxBytes = 1_500_000, redirects = 4 } = {}) {
  let current = rawUrl;
  for (let i = 0; i <= redirects; i++) {
    const url = await assertPublicUrl(current);
    const res = await fetch(url, {
      redirect: 'manual', signal: AbortSignal.timeout(timeout),
      headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9', ...headers },
    });
    if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.get('location')) {
      current = new URL(res.headers.get('location'), url).toString();
      continue;
    }
    return { status: res.status, text: await readCapped(res, maxBytes), url: url.toString() };
  }
  throw new HttpError(400, 'Too many redirects.');
}

/** Fetch JSON from a trusted API host (no SSRF check needed - fixed hosts) */
export async function fetchJson(url, { method = 'GET', headers = {}, body, timeout = 9000 } = {}) {
  const res = await fetch(url, {
    method, headers: { 'Accept': 'application/json', ...headers },
    body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
    signal: AbortSignal.timeout(timeout),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* non-json */ }
  if (!res.ok) {
    const msg = data?.errors?.[0]?.message || data?.error_description || data?.message || data?.error || text.slice(0, 160) || res.statusText;
    const err = new Error(`HTTP ${res.status}: ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`);
    err.status = res.status;
    throw err;
  }
  return data;
}
