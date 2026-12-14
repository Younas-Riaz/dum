// Shared helpers for the public-HTML store scrapers.
// Everything here works on PUBLIC pages only: no API keys, no login, no captcha bypass.
import { fetchPublic } from '../net.js';
import { parseProductHtml, toNumber } from '../providers/generic.js';
import { normalize } from '../text.js';

export { toNumber };

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';
export const HEADERS = { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' };

export const decode = (s) => String(s ?? '')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&#x27;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));

export const stripTags = (s) => decode(String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());

/** turn "//cdn.x/y.jpg" / "/img.jpg" into an absolute URL */
export function absUrl(src, base) {
  if (!src) return '';
  try { return new URL(decode(src), base || 'https://example.com').toString(); } catch { return ''; }
}

/** stable de-dup key for a scraped offer */
export function offerKey(o) {
  const u = String(o.url || '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  return u || `${normalize(o.platform)}|${normalize(o.title).slice(0, 80)}|${o.price || 0}`;
}

/** group titles that describe the same product, so the same item is not repeated */
export function dedupe(offers) {
  const out = [], seen = new Map();
  for (const o of offers) {
    if (!o || !o.title || !(Number(o.price) > 0)) continue;
    const k = offerKey(o);
    if (seen.has(k)) continue;
    const name = normalize(o.title).slice(0, 90);
    const dup = out.find((x) => x.platform === o.platform && normalize(x.title).slice(0, 90) === name);
    if (dup) continue;
    seen.set(k, true); out.push(o);
  }
  return out;
}

/* ───────── robots.txt (best effort, cached) ───────── */
const robotsCache = new Map();

/** RFC 9309 group-aware parse: only rules for `*` / our bot apply, longest match wins, Allow beats Disallow. */
function parseRobots(text) {
  const groups = [];
  let agents = [], rules = [], sawRule = false;
  const flush = () => { if (agents.length && rules.length) groups.push({ agents, rules }); agents = []; rules = []; sawRule = false; };
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase(), val = m[2].trim();
    if (key === 'user-agent') {
      if (sawRule) { flush(); }
      if (val) agents.push(val.toLowerCase());
    } else if (key === 'allow' || key === 'disallow') {
      sawRule = true;
      if (val && !rules.some((r) => r.allow === (key === 'allow') && r.path === val)) rules.push({ allow: key === 'allow', path: val });
    }
  }
  flush();
  return groups;
}

function matchesBot(agent) { return agent === '*' || agent === 'smartcomparebot' || agent.startsWith('smartcomparebot/'); }

function ruleMatches(pattern, path) {
  const anchored = pattern.endsWith('$');
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const re = new RegExp('^' + body.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + (anchored ? '$' : ''));
  return re.test(path);
}

export async function robotsAllows(url, pathHint = '/') {
  try {
    const u = new URL(url);
    let path = pathHint || '/';
    if (!path.startsWith('/')) path = '/' + path;
    if (!robotsCache.has(u.host)) {
      let rules = '';
      try { const r = await fetchPublic(`https://${u.host}/robots.txt`, { timeout: 4000, maxBytes: 120_000, headers: HEADERS }); if (r.status === 200) rules = r.text; }
      catch { /* no robots.txt → allowed */ }
      const groups = parseRobots(rules);
      const specific = groups.filter((g) => g.agents.some((a) => a !== '*' && matchesBot(a)));
      const chosen = specific.length ? specific : groups.filter((g) => g.agents.includes('*'));
      robotsCache.set(u.host, chosen.flatMap((g) => g.rules));
    }
    const rules = robotsCache.get(u.host) || [];
    const hits = rules.filter((r) => r.path !== '' && ruleMatches(r.path, path));
    if (!hits.length) return true;
    const weight = (r) => r.path.replace(/[*$]/g, '').length;
    const best = hits.reduce((a, b) => {
      const wa = weight(a), wb = weight(b);
      if (wb !== wa) return wb > wa ? b : a;
      return b.allow ? b : a;                               // equal length: Allow wins
    });
    return best.allow;
  } catch { return true; }
}

/** Rate-limit a source: at most one request every `ms` per source. */
const lastHit = new Map();
export async function throttle(source, ms = 1500) {
  if (process.env.SC_NO_RATE_LIMIT) return;
  const now = Date.now(), wait = (lastHit.get(source) || 0) + ms - now;
  lastHit.set(source, Math.max(now, now + Math.max(0, wait)));
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

/** simple TTL cache for search results */
const cache = new Map();
export function cached(key, ttl, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return Promise.resolve(hit.value);
  return Promise.resolve(fn()).then((value) => { cache.set(key, { at: Date.now(), value }); return value; }).catch((e) => {
    if (hit) return hit.value;
    throw e;
  });
}
export function clearCache() { cache.clear(); robotsCache.clear(); }

/** fetch a search page, returning { html, url } and throwing a readable error when blocked */
export async function fetchSearchPage(url, source, { timeout = 9000 } = {}) {
  let pathHint = '/';
  try { const u = new URL(url); pathHint = `${u.pathname || '/'}${u.search || ''}`; } catch { /* keep '/' */ }
  if (!(await robotsAllows(url, pathHint))) throw new Error('robots.txt disallows automated search on this store.');
  await throttle(source);
  const r = await fetchPublic(url, { timeout, maxBytes: 2_500_000, headers: HEADERS });
  if (r.status === 403 || r.status === 429) throw new Error(`Store refused the request (HTTP ${r.status}) — rate limited or blocked.`);
  if (r.status >= 400) throw new Error(`Store answered HTTP ${r.status}.`);
  const head = r.text.slice(0, 5000);
  if (/captcha|are you a human|unusual traffic|verify you are human|access denied/i.test(head)) throw new Error('Store blocked automated access (captcha / bot check).');
  return { html: r.text, url: r.url };
}

/** Read one product page (JSON-LD / Open Graph) — used when a user pastes a link. */
export async function scrapeProductPage(url) {
  const r = await fetchPublic(url, { timeout: 9000, maxBytes: 2_000_000, headers: HEADERS });
  if (r.status >= 400) throw new Error(`The site answered with HTTP ${r.status}`);
  const p = parseProductHtml(r.text);
  if (!p.title) throw new Error('No product data found on that page.');
  return {
    platform: new URL(r.url).hostname.replace(/^www\./, ''),
    title: p.title, brand: p.brand || '', image: p.image || '', price: Number(p.price) || 0, currency: p.currency || 'USD',
    rating: p.rating ?? null, review_count: p.review_count || 0, availability: p.availability || 'unknown',
    url: r.url, source_url: r.url, source: 'scrape', fetched_at: new Date().toISOString(),
  };
}
