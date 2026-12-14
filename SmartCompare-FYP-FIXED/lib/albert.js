// Albert — the SmartCompare assistant's database-grounded layer (RAG).
// Retrieval happens against albert_knowledge plus live site data (searches,
// comparisons, scraped products). Albert NEVER invents prices or specs: when
// the answer is not in the database he says so honestly.
import { normalize, similarity, keyWords, fuzzyEq } from './text.js';
import { toPKR } from './fx.js';
import { ALBERT_KNOWLEDGE } from './seed.js';

const UR = (t) => /[\u0600-\u06FF]/.test(t) || /\b(kya|hai|hain|kaise|kese|mujhe|chahiye|ka|ki|ke|ko|se|mein|aur|kitna|kitni|kitne|sasta|batao|dikhao|karo|kon|kaun|kahan|kyun|kab|aaj|hazar|lakh|wala)\b/i.test(t);
const T = (ur, en, urText) => (ur ? urText : en);
const fmt = (n) => `PKR ${Math.round(Number(n) || 0).toLocaleString('en-US')}`;
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

const STOP = new Set('a an the is are was were be to of in on at for and or this that it its me my i you your please what who how why when where which does do did can could would should kya hai hain ka ki ke ko se mein aur ya karo kro batao bata mujhe mjhe'.split(' '));

function tokens(s) { return [...new Set(keyWords(s).filter((w) => !STOP.has(w) && w.length > 1))]; }

function scoreKnowledge(row, msg) {
  const q = tokens(msg);
  if (!q.length) return 0;
  const hay = tokens(`${row.question || ''} ${row.tags || ''} ${row.key || ''}`);
  let hit = 0, exact = 0;
  for (const t of q) {
    if (hay.some((h) => h === t)) { hit++; if (t.length > 3) exact++; }
    else if (hay.some((h) => fuzzyEq(h, t))) hit += 0.6;
  }
  const cover = hit / q.length;
  const text = similarity(msg, `${row.question || ''} ${row.tags || ''}`);
  return cover * 0.6 + text * 0.4 + Math.min(0.15, exact * 0.03);
}

/** pick the best trusted answer from the knowledge base */
export function bestKnowledge(message, rows) {
  let best = null;
  for (const row of rows || []) {
    const s = scoreKnowledge(row, message);
    if (!best || s > best.s) best = { row, s };
  }
  return best && best.s >= 0.42 ? best : null;
}

/** Site statistics that Albert may quote — always labelled as SmartCompare usage. */
export async function siteFacts(store) {
  if (!store) return null;
  try {
    const [history, comparisons, scraped, analytics] = await Promise.all([
      store.list('history', null, { desc: true, limit: 1200 }),
      store.list('comparisons', null, { desc: true, limit: 400 }),
      store.list('scraped', null, { desc: true, limit: 60 }),
      store.list('analytics', null, { desc: true, limit: 800 }),
    ]);
    const counts = new Map();
    for (const h of history) { const k = clean(h.query); if (k) counts.set(k.toLowerCase(), { q: k, n: (counts.get(k.toLowerCase())?.n || 0) + 1 }); }
    const topSearches = [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 6);
    const pairCounts = new Map();
    for (const c of comparisons) {
      const names = (Array.isArray(c.items) ? c.items : []).map((i) => clean(i.name || '')).filter(Boolean);
      if (names.length >= 2) { const k = names.slice(0, 3).join(' vs '); pairCounts.set(k, (pairCounts.get(k) || 0) + 1); }
    }
    const topPairs = [...pairCounts].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n).slice(0, 5);
    const recent = scraped.filter((p) => Number(p.price) > 0).slice(0, 6).map((p) => ({ name: p.name, price: p.price, currency: p.currency, source: p.source, url: p.url, fetched_at: p.fetched_at }));
    return { searches: history.length, comparisons: comparisons.length, scraped: scraped.length, topSearches, topPairs, recent, events: analytics.length };
  } catch { return null; }
}

const TREND = /\b(most searched|trending|trends?|popular|top searches|what.*people.*(search|compare)|log|history|analytics|kitn[ae].*(search|compare)|mashhoor|trend)\b/i;
const NEW = /\b(new|latest|recent|fresh|scraped|scrape)\b.*\b(product|item|offer|deal)|scraped products|latest products|naye products/i;

/** Try to answer from live site data. Returns a reply object or null. */
export async function answerFromSite(message, lang, store) {
  const ur = lang === 'ur';
  const facts = await siteFacts(store);
  if (!facts) return null;
  if (TREND.test(message)) {
    if (!facts.topSearches.length && !facts.topPairs.length) {
      return { intent: 'albert_trends', reply: T(ur, 'There are no SmartCompare searches logged yet, so I have no real trend to show. Search for a product first and the most-searched list will fill up.', 'Abhi SmartCompare par koi search log nahi hui, is liye main koi trend nahi dikha sakta. Pehle koi product search karein, phir most-searched list bhare gi.'), actions: [{ label: T(ur, 'Open Compare', 'Compare kholein'), href: '/compare' }] };
    }
    const lines = facts.topSearches.slice(0, 5).map((x, i) => `${i + 1}. **${x.q}** — ${x.n}×`).join('\n');
    const pairs = facts.topPairs.slice(0, 3).map((x) => `• ${x.name} (${x.n}×)`).join('\n');
    return {
      intent: 'albert_trends',
      reply: `${T(ur, 'These are **SmartCompare usage trends** (not global market data), based on', 'Yeh **SmartCompare ke apne usage trends** hain (global market data nahi), based on')} ${facts.searches} ${T(ur, 'searches', 'searches')}:\n${lines}${pairs ? `\n\n${T(ur, 'Most compared combinations:', 'Sab se zyada compare kiye gaye combinations:')}\n${pairs}` : ''}`,
      actions: [{ label: T(ur, 'Open trends', 'Trends kholein'), href: '/trends' }],
    };
  }
  if (NEW.test(message) && facts.recent.length) {
    const lines = facts.recent.slice(0, 5).map((p) => `• **${p.name}** — ${fmt(toPKR(p.price, p.currency))}${p.source ? ` · ${p.source}` : ''}`).join('\n');
    return {
      intent: 'albert_scraped',
      reply: `${T(ur, `Here are the latest ${facts.recent.length} products actually scraped from public store pages:`, `Yeh hain latest ${facts.recent.length} products jo public store pages se scrape hue:`)}\n${lines}\n\n${T(ur, 'Prices are real but change often — confirm on the store before buying.', 'Prices asli hain magar badalti rehti hain — khareedne se pehle store par confirm karein.')}`,
      actions: [{ label: T(ur, 'Search the web stores', 'Web stores search karein'), href: '/compare' }],
    };
  }
  return null;
}

/** Main RAG entry: answer from site data first, then the knowledge base. */
export async function albertAnswer({ message, lang, store, knowledge }) {
  const hit = await answerFromSite(message, lang, store);
  if (hit) return hit;
  const rows = (knowledge && knowledge.length ? knowledge : ALBERT_KNOWLEDGE);
  const best = bestKnowledge(message, rows);
  if (!best) return null;
  const ur = lang === 'ur' && best.row.answer_ur;
  return {
    intent: 'albert',
    reply: ur ? best.row.answer_ur : best.row.answer_en,
    actions: [{ label: T(ur, 'Compare products', 'Products compare karein'), href: '/compare' }],
    confidence: Math.min(0.95, 0.5 + best.s / 2),
  };
}

export { ALBERT_KNOWLEDGE };
