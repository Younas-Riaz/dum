// Albert AI Assistant NLP engine
//  pipeline: normalise -> Urdu-script map -> synonym canonicalisation -> stop-words -> stemming
//  intent  : TF-IDF cosine similarity against labelled examples (+ rule overrides for math / money / compare)
//  entities: products (fuzzy), categories, budget (k / hazar / lakh / $), usage tags, stores
//  memory  : conversation context (last products, category, budget) is round-tripped by the client
//  grounded: Albert knowledge base + live site data (searches, comparisons, scraped products)
//  fallback: Claude (if ANTHROPIC_API_KEY) -> Wikipedia -> friendly "I don't know yet"
import { normalize, fuzzyEq } from './text.js';
import { albertAnswer } from './albert.js';
import { card, searchProducts } from './catalog.js';
import { comparableFromProduct, scoreItems } from './score.js';
import { toPKR, convert, knownCurrency, RATES } from './fx.js';
import { fetchJson } from './net.js';
import { chat as llmChat, llmEnabled } from './llm.js';
import { knowledgeAnswer, calculatorAnswer } from './knowledge.js';
import { pick } from './util.js';

// ───────────────────────── vocabulary ─────────────────────────
const URDU_SCRIPT = { 'سلام': 'salam', 'السلام': 'salam', 'ہیلو': 'hello', 'قیمت': 'price', 'کتنی': 'kitni', 'کتنا': 'kitna', 'موبائل': 'mobile', 'فون': 'phone', 'لیپ': 'laptop', 'ٹاپ': '', 'سستا': 'sasta', 'سستی': 'sasti', 'بہترین': 'behtareen', 'شکریہ': 'shukriya', 'کیا': 'kya', 'ہے': 'hai', 'مجھے': 'mujhe', 'چاہیے': 'chahiye', 'دکھاؤ': 'dikhao', 'موازنہ': 'compare', 'گھڑی': 'watch', 'ہیڈفون': 'headphone', 'کیمرہ': 'camera', 'بجٹ': 'budget', 'اور': 'aur', 'کی': 'ki', 'کا': 'ka', 'میں': 'mein', 'کون': 'kon', 'بتاؤ': 'batao', 'خدا': 'khuda', 'حافظ': 'hafiz' };

const SYN = {};
const syn = (canon, list) => list.split(' ').forEach((w) => { SYN[w] = canon; });
syn('hello', 'hi hello hey hy hlo helo heya salam salaam assalam aoa asalam namaste morning evening afternoon');
syn('bye', 'bye goodbye hafiz alvida ciao tc');
syn('thanks', 'thanks thank thx shukriya shukria meherbani jazakallah tysm appreciate');
syn('price', 'price prices qeemat keemat kimat qimat rate daam dam cost costs kitna kitni kitne kitnay much');
syn('cheap', 'cheap cheapest cheaper sasta sasti saste sastay affordable economical kifayati low lowest');
syn('best', 'best top behtareen behtar acha achi achay acche achhe zabardast recommend recommended suggest suggestion sujhao better ideal perfect good great');
syn('compare', 'compare comparison comparing vs versus muqabla muqabala mukabla farq difference differences between');
syn('show', 'show dikhao dikha dikhaye dikhaiye find search talash dhundo dhoondo list give batao bata btao bataiye tell');
syn('want', 'want need looking chahiye chahye chaiye chahta chahti lena lun khareedna kharidna buy purchase lene order');
syn('deal', 'deal deals discount discounts offer offers sale sales chhoot rebate');
syn('rating', 'rated rating ratings review reviews stars');
syn('phone', 'mobile mobiles phone phones smartphone smartphones cellphone handset fone mobail mobaile');
syn('laptop', 'laptop laptops notebook notebooks computer computers pc');
syn('headphone', 'headphone headphones earbuds earbud earphone earphones headset speaker speakers');
syn('watch', 'watch watches smartwatch smartwatches wearable wearables band tracker');
syn('tablet', 'tablet tablets tab');
syn('gaming', 'console consoles gaming game games gamer playstation xbox');
syn('alert', 'track tracking alert alerts notify notification notifications remind');
syn('favorite', 'favorite favourite favorites favourites wishlist save saved pasandida');
syn('account', 'signup register registration account login signin logout password forgot profile');
syn('contact', 'contact support helpline complaint shikayat');
syn('plan', 'plan plans pricing subscription premium upgrade membership');
syn('photo', 'photo picture pic image tasveer upload');
syn('theme', 'dark light theme night');
syn('screen', 'screen responsive device size tablet-view');
syn('time', 'time date aaj waqt baje tareekh tarikh');
syn('joke', 'joke jokes funny mazaq latifa lateefa hasao');
syn('who', 'who kon kaun');
syn('what', 'what kya');
syn('how', 'how kaise kese kaisay kesay');
syn('where', 'where kahan kahaan');
syn('why', 'why kyun kyu kiun');
syn('more', 'more mazeed next another dusra doosra');

const STOP = new Set(('the a an is are am was were be to of in on at for and or this that it its me my i you your please plz pls can could would will do does did hai hain ho hoga hogi ka ki ke ko se mein me par pe tha thi mujhe mjhe mera meri apna aap ap tum main mai hum ye yeh wo woh us yar yaar bhai jee ji na to bhi hi sirf koi kuch some any also just tak ky k karo kro kijiye kijye karen karein kren karna krna kare dijiye den dena kar do').split(' '));
const LIGHT_STOP = new Set('the a an is are am was were be to of in on at for and or this that it its me my i please plz pls hai hain ho hoga hogi ka ki ke ko se mein me par pe tha thi mujhe mjhe mera meri apna aap ap tum main mai hum ye yeh wo woh us yar yaar bhai jee ji na to bhi hi sirf koi kuch'.split(' '));
const PRON = new Set(['it', 'this', 'that', 'isko', 'iska', 'uska', 'usko', 'iski', 'uski', 'wo', 'ye', 'yeh', 'woh', 'inka', 'unka', 'iske', 'uske']);
const UR_MARK = new Set('kya hai hain kaise kese kaisa mujhe mjhe chahiye chahye nahi nhi ka ki ke ko se mein me aur ya par pe kon kaun kitna kitni kitne acha achi sasta sasti batao bata dikhao dikha karo kro krna karna hoga hogi mera meri aap ap tum main mai bhai yaar jaldi abhi wala wali lena lun dena kahan kab kyun kyu lekin magar bohat bahut zyada kam sab koi kuch kar ho tha thi hum humein aaj kal shukriya jee ji salam assalam walaikum wali wale hazar lakh'.split(' '));

export const stem = (w) => {
  if (w.length <= 3 || /\d/.test(w)) return w;
  if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
  if (w.endsWith('ss')) return w;
  if (w.endsWith('s') && w.length > 3) return w.slice(0, -1);
  if (w.endsWith('ing') && w.length > 6) return w.slice(0, -3);
  return w;
};

export function analyze(text) {
  let raw = String(text || '').slice(0, 500);
  raw = raw.replace(/[\u0600-\u06FF]+/g, (w) => URDU_SCRIPT[w] ?? w);
  const norm = normalize(raw);
  const all = norm.split(' ').filter(Boolean);
  const urdu = /[\u0600-\u06FF]/.test(text) || all.filter((w) => UR_MARK.has(w)).length >= (all.length <= 3 ? 1 : 2);
  const pron = all.some((w) => PRON.has(w));
  const canon = all.map((w) => SYN[w] || SYN[stem(w)] || w);
  const toks = canon.filter((w) => !STOP.has(w)).map(stem);          // for entities / rules
  const ctoks = canon.filter((w) => !LIGHT_STOP.has(w)).map(stem);   // for the intent classifier (keeps "can you do")
  return { raw, norm, all, toks, ctoks, lang: urdu ? 'ur' : 'en', pron };
}

// ───────────────────────── intents ─────────────────────────
const EXAMPLES = {
  greeting: ['hi', 'hello', 'hey there', 'assalam o alaikum', 'salam', 'good morning', 'hello bot', 'aoa kya haal hai'],
  goodbye: ['bye', 'goodbye', 'see you later', 'khuda hafiz', 'allah hafiz', 'ok bye', 'chal bye'],
  thanks: ['thanks', 'thank you so much', 'shukriya', 'thx', 'great thanks for the help', 'bohat shukriya', 'jazakallah'],
  how_are_you: ['how are you', 'how are you doing', 'kaise ho', 'kya haal hai', 'aap kaise hain', 'whats up', 'sab theek'],
  identity: ['who are you', 'what is your name', 'tum kon ho', 'aap kaun hain', 'what are you', 'apna naam batao', 'are you a robot', 'are you human'],
  creator: ['who made you', 'who created you', 'who built this bot', 'tumhe kisne banaya', 'kis ne banaya', 'who is your developer'],
  capabilities: ['what can you do', 'help me', 'how can you help', 'what are your features', 'tum kya kar sakte ho', 'madad karo', 'help', 'kya kya puch sakta hun', 'menu'],
  site_about: ['what is smartcompare', 'about this website', 'tell me about this site', 'ye website kya hai', 'how does this site work', 'what does this app do', 'smartcompare kya hai'],
  platforms: ['which stores do you support', 'do you support amazon', 'amazon ebay etsy shopify', 'which platforms are supported', 'kon kon se stores hain', 'can you compare ebay prices', 'etsy support', 'live prices from amazon', 'daraz priceoye stores'],
  compare_how: ['how to compare products', 'how do i compare two products', 'product compare kaise karen', 'compare kaise hota hai', 'how does comparison work', 'side by side comparison how'],
  link_how: ['compare using link', 'paste product link', 'compare by url', 'link se compare kaise karen', 'amazon link compare', 'how to compare using a product url'],
  photo_how: ['compare using photo', 'search by image', 'upload picture to find product', 'photo se compare kaise karen', 'tasveer se product dhundo', 'can i upload a product photo', 'image search'],
  alert_how: ['how to track price', 'price alert kaise lagayen', 'notify me when price drops', 'set price alert', 'price tracking how', 'price girne par alert'],
  favorite_how: ['how to save favorites', 'add to wishlist', 'favorite kaise karen', 'save product for later', 'pasandida products kahan hain'],
  account_how: ['how to sign up', 'create account', 'account kaise banayen', 'how do i login', 'i forgot my password', 'register kaise karen', 'login problem'],
  plan_info: ['what are the plans', 'premium plan price', 'is it free', 'subscription cost', 'plan kitne ka hai', 'free plan features', 'upgrade my account', 'pricing plans'],
  contact_support: ['how to contact you', 'customer support', 'i have a complaint', 'contact kaise karen', 'support number', 'email address of support', 'rabta kaise karen'],
  theme_how: ['how to enable dark mode', 'dark mode kaise on karen', 'switch to light theme', 'change theme', 'night mode', 'how to change screen size', 'mobile view tablet view desktop view', 'device view switch'],
  privacy: ['is my data safe', 'privacy policy', 'do you store my data', 'terms and conditions', 'mera data safe hai'],
  joke: ['tell me a joke', 'make me laugh', 'koi joke sunao', 'say something funny', 'latifa sunao', 'joke'],
  deals: ['best deals', 'show me discounts', 'any offers today', 'biggest discount', 'sale kahan hai', 'which product has most discount', 'hot deals', 'koi discount offer hai'],
  top_rated: ['top rated products', 'best rated items', 'highest rating', 'sab se achi rating', 'most popular products', 'best reviewed'],
  cheapest: ['cheapest product', 'lowest price item', 'sab se sasta kya hai', 'most affordable thing', 'show cheap products'],
  where_buy: ['where to buy', 'which store is cheapest', 'kahan se kharidun', 'best place to buy', 'which store has lowest price', 'sab se sasta store kon sa hai'],
  recommend: ['suggest me something', 'what should i buy', 'recommend a product', 'mujhe kuch suggest karo', 'help me choose', 'konsa lena chahiye', 'best product for me'],
  affirm: ['yes', 'yeah', 'ok', 'okay', 'sure', 'haan', 'ji haan', 'theek hai', 'bilkul', 'go ahead', 'please do'],
  deny: ['no', 'nope', 'nahi', 'no thanks', 'not now', 'nahi chahiye', 'cancel'],
  compliment: ['you are great', 'good bot', 'tum bohat acche ho', 'well done', 'awesome bot', 'you are smart', 'bohat khoob', 'love this bot', 'nice work'],
  weather: ['what is the weather', 'will it rain today', 'mausam kaisa hai', 'weather today', 'temperature kitna hai', 'aaj ka mausam'],
  insult: ['you are stupid', 'bakwas bot', 'useless bot', 'tum bekar ho', 'this is bad', 'worst chatbot'],
};

// TF-IDF index
const INDEX = (() => {
  const docs = [];
  for (const [intent, list] of Object.entries(EXAMPLES)) for (const ex of list) docs.push({ intent, toks: analyze(ex).ctoks });
  const df = new Map();
  for (const d of docs) for (const t of new Set(d.toks)) df.set(t, (df.get(t) || 0) + 1);
  const idf = (t) => Math.log(1 + docs.length / (1 + (df.get(t) || 0)));
  const vec = (toks) => { const m = new Map(); for (const t of toks) m.set(t, (m.get(t) || 0) + 1); for (const [t, c] of m) m.set(t, (1 + Math.log(c)) * idf(t)); return m; };
  const norm = (v) => Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0)) || 1;
  const built = docs.map((d) => { const v = vec(d.toks); return { ...d, v, n: norm(v) }; });
  return { built, vec, norm };
})();

export function classify(toks) {
  if (!toks.length) return { intent: 'unknown', score: 0, shared: 0, qlen: 0, second: 0 };
  const q = INDEX.vec(toks), qn = INDEX.norm(q);
  const best = {};
  for (const d of INDEX.built) {
    let dot = 0, shared = 0; for (const [t, w] of q) { const x = d.v.get(t); if (x) { dot += w * x; shared++; } }
    const s = dot / (qn * d.n);
    if (s > (best[d.intent]?.s || 0)) best[d.intent] = { s, shared };
  }
  const ranked = Object.entries(best).sort((a, b) => b[1].s - a[1].s);
  const [intent, top] = ranked[0] || ['unknown', { s: 0, shared: 0 }];
  return { intent, score: top.s, shared: top.shared, qlen: q.size, second: ranked[1]?.[1].s || 0 };
}

// ───────────────────────── entities ─────────────────────────
const MULT = { k: 1e3, thousand: 1e3, hazar: 1e3, hazaar: 1e3, lakh: 1e5, lac: 1e5, lakhs: 1e5, m: 1e6, million: 1e6, crore: 1e7 };
const NOT_MONEY = new Set('gb tb mah mp hz w inch hour hours hrs hr days gen mm ghz mb fps nit nits core cores gram kg'.split(' '));

export function parseBudget(norm) {
  const w = norm.replace(/(\d),(\d{3})/g, '$1$2').split(' ');
  for (let i = 0; i < w.length; i++) {
    const m = w[i].match(/^(?:rs\.?|pkr|₨|\$|usd|aed|eur|gbp)?(\d+(?:\.\d+)?)(k|thousand|hazar|hazaar|lakh|lac|lakhs|m|million|crore)?$/);
    if (!m) continue;
    const prev = w[i - 1] || '', next = w[i + 1] || '';
    const nextUnit = MULT[next] && !m[2] ? next : null;
    const unit = m[2] || nextUnit;
    if (NOT_MONEY.has(next) || NOT_MONEY.has(m[2] || '')) continue;
    const curTag = /^(rs\.?|pkr|₨|\$|usd|aed|eur|gbp)/.test(w[i]) || /^(rs\.?|pkr|rupees?|rupay|rupaye|\$|usd|dollars?|aed|eur|gbp)$/.test(prev) || /^(rs\.?|pkr|rupees?|rupay|rupaye|usd|dollars?|aed|eur|gbp)$/.test(next);
    let value = parseFloat(m[1]) * (unit ? MULT[unit] : 1);
    if (!unit && !curTag && value < 5000) continue;
    const cur = (/\$|usd|dollar/.test(w[i] + prev + next) ? 'USD' : /aed/.test(w[i] + prev + next) ? 'AED' : /eur/.test(w[i] + prev + next) ? 'EUR' : /gbp/.test(w[i] + prev + next) ? 'GBP' : 'PKR');
    if (cur !== 'PKR') value = toPKR(value, cur);
    const min = /\b(over|above|more than|minimum|min|se zyada|se ziada|zyada)\b/.test(norm);
    return { value: Math.round(value), bound: min ? 'min' : 'max', currency: cur };
  }
  return null;
}

const USAGE = {
  gaming: { words: ['gaming', 'gamer', 'pubg', 'fortnite', 'cod'], match: ['gpu', 'rtx', 'gaming', 'oled', 'nintendo', '120hz'], cats: ['gaming', 'laptops'] },
  student: { words: ['student', 'students', 'college', 'university', 'study', 'school', 'talib', 'taleb'], match: ['i5', 'ssd', 'battery', 'student'], cats: ['laptops', 'tablets'] },
  programming: { words: ['programming', 'coding', 'developer', 'programmer', 'code'], match: ['i7', 'm3', 'ram', 'developer'], cats: ['laptops'] },
  camera: { words: ['camera', 'photography', 'selfie', 'video', 'vlog'], match: ['camera', 'mp', '200mp', '48mp'], cats: ['smartphones'] },
  battery: { words: ['battery', 'backup', 'charging'], match: ['battery', 'mah', 'hours'], cats: [] },
  music: { words: ['music', 'songs', 'bass', 'noise', 'anc'], match: ['anc', 'noise', 'codec', 'ldac'], cats: ['audio'] },
  fitness: { words: ['fitness', 'gym', 'running', 'health', 'sports', 'workout'], match: ['sensors', 'ecg', 'gps', 'health'], cats: ['wearables'] },
};

const STORES = ['amazon', 'ebay', 'etsy', 'shopify', 'daraz', 'priceoye', 'shophive', 'telemart', 'ishopping', 'mercantile'];
const CATWORD = { phone: 'smartphones', laptop: 'laptops', headphone: 'audio', watch: 'wearables', tablet: 'tablets', gaming: 'gaming' };
const FUNC = new Set(['battery', 'camera', 'ram', 'storage', 'display', 'processor', 'memory', 'screen', 'weight', 'charging', 'chip', 'gpu', 'os', 'good', 'price', 'cheap', 'best', 'compare', 'show', 'want', 'deal', 'rating', 'alert', 'favorite', 'budget', 'where', 'what', 'who', 'how', 'why', 'when', 'more', 'hello', 'thanks', 'bye', 'spec', 'specification', 'feature', 'detail', 'info', 'information', 'store', 'shop', 'buy', 'available', 'availability', 'review', 'vs', 'under', 'below', 'within', 'around', 'upto', 'up', 'less', 'than', 'about', 'over', 'above', 'max', 'tell', 'me']);

function nameTokens(p) {
  const out = new Set();
  for (const w of normalize(`${p.name} ${p.brand}`).split(' ')) {
    out.add(w); w.split('-').forEach((x) => x && out.add(x));
    (w.match(/[a-z]+|\d+/g) || []).forEach((x) => out.add(x));
    (w.match(/[a-z]+\d+/g) || []).forEach((x) => out.add(x));
  }
  return out;
}

/** which catalogue products does this text talk about? */
export function matchProducts(toks, products, { allowBrandOnly = true } = {}) {
  const q = toks.filter((t) => !FUNC.has(t) && !CATWORD[t] && !STORES.includes(t) && !/^\d{4,}$/.test(t));
  if (!q.length) return [];
  const scored = [];
  for (const p of products) {
    const nt = nameTokens(p); const brand = normalize(p.brand);
    let hit = 0, strong = 0;
    for (const t of q) {
      const ok = nt.has(t) || nt.has(stem(t)) || [...nt].some((x) => fuzzyEq(x, t));
      if (ok) { hit++; if (!/^\d+$/.test(t) && t !== brand) strong++; }
    }
    const cov = hit / q.length;
    const brandOnly = q.every((t) => t === brand || fuzzyEq(t, brand));
    if (cov >= 0.6 && (strong > 0 || (allowBrandOnly && brandOnly))) scored.push({ p, cov, extra: nt.size - hit, brandOnly });
  }
  scored.sort((a, b) => b.cov - a.cov || a.extra - b.extra);
  if (!scored.length) return [];
  const top = scored[0];
  return scored.filter((s) => s.cov >= top.cov - 0.001).map((s) => s.p);
}

function categoryOf(toks, cats) {
  const ordered = [...toks.filter((t) => t !== 'gaming'), ...toks.filter((t) => t === 'gaming')];
  for (const t of ordered) { const slug = CATWORD[t]; if (slug) return cats.find((c) => c.slug === slug) || null; }
  for (const t of toks) { const c = cats.find((x) => x.slug === t || x.slug === `${t}s` || x.slug.startsWith(t)); if (c && t.length > 3) return c; }
  return null;
}
const usageOf = (toks) => Object.keys(USAGE).find((u) => USAGE[u].words.some((w) => toks.includes(stem(w)) || toks.includes(w))) || null;

// ───────────────────────── small tools ─────────────────────────
const fmt = (n) => `PKR ${Math.round(n).toLocaleString('en-US')}`;
const T = (lang, en, ur) => (lang === 'ur' ? ur : en);
const JOKES = [
  ['Why did the smartphone go to therapy? It had too many unresolved notifications.', 'Smartphone therapy mein kyun gaya? Us ki notifications ka hal nahi nikal raha tha.'],
  ['I tried to compare two laptops, but they both said "I\'m the best, trust me." So I used the Smart Score instead.', 'Do laptops compare kiye to dono ne kaha "main best hun". Phir Smart Score use kiya!'],
  ['Why was the price tag so confident? Because it knew its worth - until the discount came.', 'Price tag itna confident kyun tha? Jab tak discount nahi aaya tha!'],
  ['What do you call a shopper who always waits for a price drop? Patient zero-dollar.', 'Jo shopper hamesha price drop ka intezar kare use kya kehte hain? Sabr ka phal!'],
];

function safeMath(expr) {
  const e = expr.replace(/[x×]/gi, '*').replace(/÷/g, '/').replace(/\^/g, '**').replace(/(\d+(?:\.\d+)?)\s*%\s*of\s*(\d+(?:\.\d+)?)/gi, '($1/100*$2)').replace(/,/g, '');
  if (!/^[\d\s+\-*/().%*]+$/.test(e) || !/\d/.test(e) || !/[+\-*/%]/.test(e) || e.length > 80) return null;
  try { const v = Function(`"use strict"; return (${e})`)(); return Number.isFinite(v) ? v : null; } catch { return null; }
}

function parseConversion(norm) {
  const m = norm.match(/(\d+(?:\.\d+)?)\s*(usd|dollars?|\$|pkr|rs|rupees?|eur|euros?|gbp|pounds?|aed|dirhams?|sar|inr|cad|aud)\s*(?:to|in|into|ko|mein|me|se|=)\s*(usd|dollars?|pkr|rs|rupees?|eur|euros?|gbp|pounds?|aed|dirhams?|sar|inr|cad|aud)/);
  if (!m) return null;
  const norm2 = (c) => ({ dollar: 'USD', dollars: 'USD', $: 'USD', rs: 'PKR', rupee: 'PKR', rupees: 'PKR', euro: 'EUR', euros: 'EUR', pound: 'GBP', pounds: 'GBP', dirham: 'AED', dirhams: 'AED' }[c] || c.toUpperCase());
  const a = norm2(m[2]), b = norm2(m[3]);
  return knownCurrency(a) && knownCurrency(b) ? { amount: parseFloat(m[1]), from: a, to: b } : null;
}

// ───────────────────────── external brains ─────────────────────────
export { llmEnabled };

async function askAI(message, history, cards) {
  const catalogue = cards.slice(0, 40).map((p) => `${p.name} (${p.brand}) from PKR ${Math.round(p.lowest_pkr).toLocaleString('en-US')}, rating ${p.rating}`).join('\n') || '(the catalogue is empty - for prices suggest the Compare page, which checks Amazon, eBay, Etsy and Shopify live)';
  const system = `You are Albert, the friendly AI assistant inside SmartCompare, a price-comparison website (Amazon, eBay, Etsy, Shopify and local stores; users compare by name, link or photo). You can answer ANY question: shopping and product advice, technology, study, general knowledge, daily-life questions, writing help, maths and translations. Be accurate, clear and brief (about 150 words unless the user asks for more). Reply in the user's language; if they write Roman Urdu or Hinglish, answer in Roman Urdu. Use short paragraphs or simple bullet points ("• ") and **bold** sparingly. For shopping questions you may use this catalogue (prices in PKR):\n${catalogue}\nNever invent prices, stock or links - for live prices tell the user to open the Compare page. If you are not sure, say so honestly. Politely refuse illegal or harmful requests.`;
  return llmChat({ system, maxTokens: 700, messages: [...history.slice(-8).map((h) => ({ role: h.role === 'bot' ? 'assistant' : 'user', content: String(h.text).slice(0, 700) })), { role: 'user', content: message }] });
}

const WIKI_HEAD = { 'User-Agent': 'SmartCompareBot/4.0 (educational project)' };
async function wikipedia(query, lang = 'en') {
  const host = lang === 'ur' ? 'ur.wikipedia.org' : 'en.wikipedia.org', enc = encodeURIComponent(query);
  let title = (await fetchJson(`https://${host}/w/api.php?action=opensearch&search=${enc}&limit=1&namespace=0&format=json`, { timeout: 4500, headers: WIKI_HEAD }))?.[1]?.[0];
  if (!title) title = (await fetchJson(`https://${host}/w/api.php?action=query&list=search&srsearch=${enc}&srlimit=1&format=json`, { timeout: 4500, headers: WIKI_HEAD }))?.query?.search?.[0]?.title;
  if (!title) return null;
  const sum = await fetchJson(`https://${host}/api/rest_v1/page/summary/${encodeURIComponent(title)}`, { timeout: 4500, headers: WIKI_HEAD });
  if (!sum?.extract) return null;
  return { title: sum.title || title, extract: sum.extract.split(/(?<=[.!?\u06D4])\s+/).slice(0, 3).join(' '), url: sum.content_urls?.desktop?.page || `https://${host}/wiki/${encodeURIComponent(title)}`, source: 'Wikipedia' };
}
async function duckduckgo(query) {
  const d = await fetchJson(`https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`, { timeout: 4500, headers: WIKI_HEAD });
  const text = d?.AbstractText || d?.Answer || (d?.RelatedTopics || []).find((t) => t.Text)?.Text || '';
  if (!text) return null;
  return { title: d.Heading || query, extract: String(text).split(/(?<=[.!?])\s+/).slice(0, 3).join(' '), url: d.AbstractURL || '', source: 'DuckDuckGo' };
}

const QUESTION = /^(what|who|whom|whose|when|where|why|how|which|define|explain|tell me|is|are|was|were|can|could|does|do|did|will|capital|meaning)\b|\b(kya|kon|kaun|kab|kahan|kyun|kyu|kaise|kitna|kitni|kitne|kis|ka matlab)\b/;
function wikiQuery(norm, raw) {
  const isQ = /\?\s*$/.test(raw) || QUESTION.test(norm);
  if (!isQ) return null;
  const s = norm.replace(/^(what is|what are|what's|whats|who is|who was|who are|when was|when did|where is|where are|why is|why do|how does|how do|define|explain|tell me about|meaning of|about)\s+/, '')
    .replace(/\s+(kya hai|kya hota hai|kon hai|kaun hai|kon tha|kaun tha|kab hua|kahan hai|ke bare mein|k bare me|batao|bataiye)$/, '').replace(/^(a|an|the)\s+/, '').trim();
  return s.length > 1 ? s.slice(0, 100) : null;
}

// ───────────────────────── response builder ─────────────────────────
const SUGGEST_NOCAT = {
  en: ['What is OLED?', 'How to compare by link?', 'Convert 100 usd to pkr', 'Tell me a joke'],
  ur: ['OLED kya hota hai?', 'Link se compare kaise karen?', '100 usd ko pkr mein badlo', 'Koi joke sunao'],
};
const SUGGEST = {
  en: ['Best phone under 100k', 'Compare iPhone 16 vs Galaxy S25', 'Show top deals', 'How to compare by link?'],
  ur: ['100k tak best phone', 'iPhone 16 vs Galaxy S25 compare karo', 'Top deals dikhao', 'Link se compare kaise karen?'],
};

export async function respond({ message, history = [], ctx = {}, db, tz, store, knowledge = [] }) {
  const a = analyze(message);
  const lang = a.lang;
  const { products, cats, catMap } = db;
  const cards = products.map((p) => card(p, catMap));
  const byId = new Map(cards.map((c) => [c.id, c]));
  const out = (intent, reply, extra = {}) => ({ intent, reply, cards: [], actions: [], suggestions: extra.suggestions || (cards.length ? SUGGEST : SUGGEST_NOCAT)[lang], ctx: extra.ctx || ctx, confidence: extra.confidence ?? 0.9, source: 'nlp', lang, ...extra });
  const cardOf = (p) => byId.get(p.id);
  const topCards = (arr, n = 4) => arr.slice(0, n);
  const newCtx = (patch) => ({ ...ctx, ...patch });
  const lines = (c) => `• **${c.name}**: ${fmt(c.lowest_pkr)} on ${c.best_store}${c.discount_pct ? ` (${c.discount_pct}% off)` : ''} · ★${c.rating}`;

  if (!a.toks.length && !a.all.length) return out('empty', T(lang, 'Please type your question - I am listening!', 'Apna sawal likhein, main sun raha hun!'));

  // 1) math / money / time ───────────────────────────────
  const conv = parseConversion(a.norm);
  if (conv) { const v = convert(conv.amount, conv.from, conv.to); return out('currency', T(lang, `**${conv.amount} ${conv.from} ≈ ${v.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${conv.to}** (approximate rate: 1 USD ≈ PKR ${RATES.USD}).`, `**${conv.amount} ${conv.from} ≈ ${v.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${conv.to}** (andazan rate: 1 USD ≈ PKR ${RATES.USD}).`)); }
  const mathExpr = a.raw.replace(/^(calculate|calc|solve|what is|what's|whats|kitna hota hai|hisab)\s*/i, '').replace(/\s*(=|\?)+\s*$/, '');
  const mv = safeMath(mathExpr);
  if (mv !== null) return out('math', `**${mathExpr.trim()} = ${Number.isInteger(mv) ? mv.toLocaleString('en-US') : +mv.toFixed(6)}**`);
  if (/\b(time|date|day)\b/.test(a.norm) && /\b(what|kya|current|abhi|today|aaj|kitne|baje|tareekh|tarikh)\b/.test(a.norm) && !/product|price|deal/.test(a.norm)) {
    let zone = 'Asia/Karachi'; try { if (tz) { new Intl.DateTimeFormat('en', { timeZone: tz }); zone = tz; } } catch { /* bad tz */ }
    const d = new Date();
    return out('time', T(lang, `It is **${d.toLocaleTimeString('en-US', { timeZone: zone, hour: '2-digit', minute: '2-digit' })}** on **${d.toLocaleDateString('en-US', { timeZone: zone, weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}** (${zone}).`, `Abhi **${d.toLocaleTimeString('en-US', { timeZone: zone, hour: '2-digit', minute: '2-digit' })}** baje hain, **${d.toLocaleDateString('en-US', { timeZone: zone, weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}** (${zone}).`));
  }

  const calc = calculatorAnswer(a.norm, lang);
  if (calc) return out(calc.intent, calc.reply);
  const kn = knowledgeAnswer(a.norm, lang, a.toks, { allowBare: false });      // "what is OLED?", "SSD vs HDD", "what to check in a laptop"
  if (kn) return out(kn.intent, kn.reply, { source: 'knowledge' });

  // 2) entities ──────────────────────────────────────────
  const budget = parseBudget(a.norm);
  const cat = categoryOf(a.toks, cats);
  const usage = usageOf(a.toks);
  const storeHit = a.all.find((w) => STORES.includes(w));
  let prods = matchProducts(a.toks, products);
  if (!prods.length && a.pron && ctx.products?.length) prods = ctx.products.map((id) => products.find((p) => p.id === id)).filter(Boolean).slice(0, 1);
  const has = (t) => a.toks.includes(t);
  if (cat && prods.length > 1) { const inCat = prods.filter((p) => catMap.get(p.category_id)?.slug === cat.slug); if (inCat.length) prods = inCat; }
  const addressesBot = a.all.some((w) => ['tum', 'aap', 'ap', 'you', 'tu', 'tumhe', 'aapko'].includes(w));

  // compare "A vs B" ───────────────────────────────────
  const sides = a.norm.split(/\b(?:vs\.?|versus|v\/s|ya|or|aur|and|with|se|ke muqabil|ka muqabla|bamukabil)\b/).map((s) => s.trim()).filter(Boolean);
  let pair = [];
  if (sides.length >= 2) for (const s of sides) { const m = matchProducts(analyze(s).toks, products); const inCat = cat ? m.filter((x) => catMap.get(x.category_id)?.slug === cat.slug) : m; const top = (inCat.length ? inCat : m).sort((x, y) => y.rating - x.rating)[0]; if (top && !pair.some((p) => p.id === top.id)) pair.push(top); }
  if (pair.length < 2 && prods.length >= 2 && has('compare')) pair = prods.slice(0, 3);
  if (pair.length < 2 && has('compare') && prods.length === 1 && ctx.products?.length) { const other = products.find((p) => p.id === ctx.products[0] && p.id !== prods[0].id); if (other) pair = [other, prods[0]]; }
  if (pair.length >= 2 && (has('compare') || sides.length >= 2)) {
    const items = pair.slice(0, 3).map((p) => comparableFromProduct(p, catMap.get(p.category_id)));
    const verdict = scoreItems(items);
    const ids = items.map((i) => i.id);
    const body = items.map((i) => `• **${i.name}**: ${fmt(i.lowest_pkr)} (${i.best?.platform}) · ★${i.rating} · Smart Score **${i.score.score}**`).join('\n');
    return out('compare_products', `${T(lang, 'Here is the comparison:', 'Ye raha muqabla:')}\n${body}\n\n🏆 ${verdict.summary}`, {
      cards: items.map((i) => byId.get(i.id)), actions: [{ label: T(lang, 'Open full comparison', 'Poora comparison kholein'), href: `/compare?ids=${ids.join(',')}` }],
      ctx: newCtx({ products: ids, category: items[0].category_slug }), suggestions: T(lang, ['Which is cheaper?', 'Show top deals', 'Track price'], ['Kaun sasta hai?', 'Top deals dikhao', 'Price track karo']).map(String) });
  }

  if (a.toks.length <= 2 && a.toks.every((t) => t === 'more' || t === 'show') && has('more') && !ctx.products?.length) return out('more_none', T(lang, 'Tell me what you are looking for first, for example "best phone under 100k".', 'Pehle batayen kya dhoondh rahe hain, jaise "100k tak best phone".'));
  if (a.toks.length === 1 && has('price')) return out('ask_product', T(lang, 'Which product\'s price do you want? For example "iPhone 16 price".', 'Kis product ki price chahiye? Jaise "iPhone 16 ki price".'));

  // 3) product-specific ────────────────────────────────
  if (prods.length && !(budget && (has('want') || has('best')) && prods.length > 3)) {
    const list = prods.slice(0, 4); const first = list[0]; const c = cardOf(first);
    const ctxP = newCtx({ products: list.map((p) => p.id), category: c.category_slug });
    if (has('alert')) return out('price_alert', T(lang, `Open **${first.name}** and press **Track price** to get an alert when it drops. You need a free account for alerts.`, `**${first.name}** kholein aur **Track price** dabayen - price girne par alert milega. Iske liye free account chahiye.`), { cards: [c], actions: [{ label: T(lang, 'Open product', 'Product kholein'), href: `/product/${first.id}` }], ctx: ctxP });
    if (has('spec') || has('specification') || has('feature') || has('detail') || /\b(camera|battery|ram|storage|display|processor)\b/.test(a.norm)) {
      const asked = a.norm.match(/\b(camera|battery|ram|storage|display|processor|chip|gpu|weight|charging|connectivity|os|screen|memory)\b/)?.[1];
      const key = { screen: 'display', memory: 'ram' }[asked] || asked;
      const hit = key && (first.specs || []).find((s) => s.k.toLowerCase().includes(key));
      const sp = [hit, ...(first.specs || []).filter((s) => s !== hit)].filter(Boolean).slice(0, hit ? 5 : 8).map((s, i) => `${i === 0 && hit ? '👉' : '•'} ${s.k}: ${s.v}`).join('\n');
      return out('specs', `**${first.name}**\n${sp}`, { cards: [c], actions: [{ label: T(lang, 'Full details', 'Poori tafseel'), href: `/product/${first.id}` }], ctx: ctxP });
    }
    if (has('where') || has('store') || storeHit) {
      const offers = [...(first.sources || [])].sort((x, y) => toPKR(x.price, x.currency) - toPKR(y.price, y.currency)).slice(0, 4);
      return out('where_buy', `${T(lang, `Best places to buy **${first.name}**:`, `**${first.name}** kahan se lein:`)}\n${offers.map((o, i) => `${i === 0 ? '🏆' : '•'} **${o.platform}**: ${fmt(toPKR(o.price, o.currency))} · ${o.shipping === 'Free' ? T(lang, 'free delivery', 'free delivery') : o.shipping} · ${o.delivery_days}`).join('\n')}`, {
        cards: [c], actions: [{ label: T(lang, 'Check live prices (Amazon/eBay/Etsy)', 'Live prices dekhein (Amazon/eBay/Etsy)'), href: `/compare?find=${encodeURIComponent(first.name)}` }], ctx: ctxP });
    }
    if (list.length > 1) return out('product_list', T(lang, `I found ${list.length} matching products:`, `${list.length} products mile:`) + '\n' + list.map((p) => lines(cardOf(p))).join('\n'), { cards: list.map(cardOf), ctx: ctxP });
    return out('price_query', `**${first.name}**\n${T(lang, 'Lowest price', 'Sab se kam price')}: **${fmt(c.lowest_pkr)}** ${T(lang, 'on', 'par')} ${c.best_store}${c.discount_pct ? ` (${c.discount_pct}% off)` : ''}\n${T(lang, 'Rating', 'Rating')}: ★${c.rating} (${c.review_count.toLocaleString('en-US')} reviews) · ${c.store_count} ${T(lang, 'stores', 'stores')}`, {
      cards: [c], actions: [{ label: T(lang, 'See all stores', 'Tamam stores dekhein'), href: `/product/${first.id}` }, { label: T(lang, 'Live prices', 'Live prices'), href: `/compare?find=${encodeURIComponent(first.name)}` }], ctx: ctxP,
      suggestions: T(lang, ['Show specs', 'Where to buy?', 'Compare with Galaxy S25', 'Track price'], ['Specs dikhao', 'Kahan se lun?', 'Galaxy S25 se compare karo', 'Price track karo']) });
  }

  // 4) recommendations (category / usage / budget) ─────
  const cheaperThanLast = has('cheap') && ctx.products?.length && !cat && !budget;
  const howQ = has('how') && !(cat || budget);
  const moreQ = has('more') && a.toks.every((t) => t === 'more' || t === 'show') && !!(ctx.category || ctx.products?.length);
  const wantsRec = moreQ || !howQ && (addressesBot ? (cat || budget) : cat || budget || has('best') || has('cheap') || has('deal') || has('rating') || (usage && (has('want') || has('show'))));
  if (wantsRec && !cards.length) {
    return out('recommend', T(lang, 'My catalogue is empty right now, but I can check the live stores (Amazon, eBay, Etsy, Shopify) for you. Tap the button, or type the product name on the Compare page.', 'Abhi meri catalogue khali hai, magar main live stores (Amazon, eBay, Etsy, Shopify) mein dhoondh sakta hun. Neeche button dabayein ya Compare page par product ka naam likhein.'), { actions: [{ label: T(lang, 'Search live stores', 'Live stores dekhein'), href: `/compare?find=${encodeURIComponent(a.raw.slice(0, 80))}` }] });
  }
  if (wantsRec && !['greeting', 'thanks'].includes(classify(a.ctoks).intent)) {
    let pool = cards.slice(); let title = '';
    let catUse = cat || (ctx.category && (has('cheap') || has('more') || a.pron) ? cats.find((c) => c.slug === ctx.category) : null);
    if (!catUse && usage && USAGE[usage].cats.length) { const u = pool.filter((c) => USAGE[usage].cats.includes(c.category_slug)); if (u.length) pool = u; }
    if (catUse) pool = pool.filter((c) => c.category_slug === catUse.slug);
    if (usage) {
      const kw = USAGE[usage].match;
      const full = new Map(products.map((p) => [p.id, normalize(`${p.name} ${p.description} ${(p.specs || []).map((s) => `${s.k} ${s.v}`).join(' ')}`)]));
      pool = pool.map((c) => ({ ...c, _u: kw.filter((k) => full.get(c.id)?.includes(k)).length })).sort((x, y) => y._u - x._u || y.rating - x.rating);
      const bestU = pool[0]?._u || 0; if (bestU > 0) pool = pool.filter((c) => c._u >= Math.max(1, bestU - 1));
    }
    const limit = budget?.value || (cheaperThanLast ? Math.round((byId.get(ctx.products[0])?.lowest_pkr || 0) * 0.95) : 0);
    if (limit) pool = pool.filter((c) => (budget?.bound === 'min' ? c.lowest_pkr >= limit : c.lowest_pkr <= limit * (cheaperThanLast ? 1 : 1.02)));
    if (has('deal')) pool.sort((x, y) => y.discount_pct - x.discount_pct);
    else if (has('cheap') && !has('best')) pool.sort((x, y) => x.lowest_pkr - y.lowest_pkr);
    else if (has('rating') && !budget) pool.sort((x, y) => y.rating - x.rating);
    else if (!usage) pool.sort((x, y) => (y.rating * 20 - y.lowest_pkr / 20000) - (x.rating * 20 - x.lowest_pkr / 20000));
    const offset = has('more') && ctx.offset ? ctx.offset : 0;
    const show = pool.slice(offset, offset + 4);
    title = T(lang, `${has('deal') ? 'Top deals' : has('cheap') && !has('best') ? 'Most affordable options' : 'My picks'}${catUse ? ` in ${catUse.name}` : ''}${usage ? ` for ${usage}` : ''}${budget ? ` ${budget.bound === 'min' ? 'above' : 'under'} ${fmt(budget.value)}` : ''}:`,
      `${has('deal') ? 'Top deals' : has('cheap') && !has('best') ? 'Sab se sasti options' : 'Meri tajweez'}${catUse ? ` (${catUse.name})` : ''}${usage ? ` - ${usage} ke liye` : ''}${budget ? ` ${fmt(budget.value)} ${budget.bound === 'min' ? 'se zyada' : 'tak'}` : ''}:`);
    if (!show.length && has('more')) return out('more_end', T(lang, 'That is everything I have for this search. Try a different budget or category!', 'Is search ke liye bas itna hi hai. Doosra budget ya category try karein!'), { ctx: newCtx({ offset: 0 }) });
    if (!show.length) {
      const near = cards.filter((c) => !catUse || c.category_slug === catUse.slug).sort((x, y) => x.lowest_pkr - y.lowest_pkr).slice(0, 3);
      const q = a.all.filter((w) => !/\d/.test(w) && !STOP.has(w) && !SYN[w]).join(' ') || catUse?.name || '';
      return out('recommend', `${T(lang, `Nothing${budget ? ` under ${fmt(budget.value)}` : ''} matched${catUse ? ` in ${catUse.name}` : ''}. The most affordable options are:`, `${budget ? `${fmt(budget.value)} tak ` : ''}koi product nahi mila${catUse ? ` (${catUse.name})` : ''}. Sab se sasti options ye hain:`)}\n${near.map((c) => `• **${c.name}** - ${fmt(c.lowest_pkr)} ${T(lang, 'at', 'par')} ${c.best_store}`).join('\n')}`, {
        cards: near, ctx: newCtx({ products: near.map((c) => c.id), category: catUse?.slug || ctx.category }), actions: q ? [{ label: T(lang, 'Search live stores', 'Live stores dekhein'), href: `/compare?find=${encodeURIComponent(q)}` }] : [] });
    }
    const why = (c) => [c.rating >= 4.7 ? `★${c.rating} top rated` : `★${c.rating}`, `${fmt(c.lowest_pkr)} ${T(lang, 'at', 'par')} ${c.best_store}`, c.discount_pct ? `${c.discount_pct}% off` : ''].filter(Boolean).join(' · ');
    return out(has('deal') ? 'deals' : has('cheap') && !has('best') ? 'cheapest' : 'recommend', `${title}\n${show.map((c, i) => `${i === 0 ? '🏆' : '•'} **${c.name}** - ${why(c)}`).join('\n')}`, {
      cards: show, ctx: newCtx({ products: show.map((c) => c.id), category: catUse?.slug || ctx.category, budget: limit || ctx.budget, offset: offset + 4 }),
      actions: show.length > 1 ? [{ label: T(lang, 'Compare these', 'Inhein compare karein'), href: `/compare?ids=${show.slice(0, 3).map((c) => c.id).join(',')}` }] : [],
      suggestions: T(lang, ['Show cheaper', 'Show more', 'Compare these', 'Where to buy the first one?'], ['Aur sasta dikhao', 'Aur dikhao', 'Inhein compare karo', 'Pehla kahan se lun?']) });
  }

  const kn2 = knowledgeAnswer(a.norm, lang, a.toks, { allowBare: true });
  if (kn2) return out(kn2.intent, kn2.reply, { source: 'knowledge' });

  // 5) trained intents ─────────────────────────────────
  const cls = classify(a.ctoks);
  const enough = cls.shared >= 2 || cls.qlen <= 2;                 // one lucky shared word is not enough for a long sentence
  const confident = enough && (cls.score >= 0.5 || (cls.score >= 0.38 && cls.score - cls.second >= 0.12)) && !(llmEnabled() && cls.score < 0.7 && a.ctoks.length > 3);
  if (confident) {
    const I = cls.intent;
    const hour = new Date().toLocaleString('en-US', { timeZone: tz || 'Asia/Karachi', hour: 'numeric', hour12: false });
    const R = {
      greeting: () => T(lang, `${+hour < 12 ? 'Good morning' : +hour < 18 ? 'Good afternoon' : 'Good evening'}! 👋 I'm **Albert**, your SmartCompare AI assistant. I can compare products, find deals, check live Amazon/eBay/Etsy prices, and answer general questions. What are you looking for?`, `Assalam o Alaikum! 👋 Main **Albert** hun, aap ka SmartCompare AI assistant. Products compare karna, deals dhoondna, Amazon/eBay/Etsy ki live prices dekhna - sab main kar sakta hun. Aap kya dhoondh rahe hain?`),
      goodbye: () => T(lang, 'Goodbye! Come back anytime for the best deals. 👋', 'Khuda hafiz! Behtareen deals ke liye wapas aayein. 👋'),
      thanks: () => T(lang, 'You\'re welcome! Anything else I can help with?', 'Koi baat nahi! Aur kuch madad chahiye?'),
      how_are_you: () => T(lang, 'I\'m doing great, thanks for asking! Ready to help you save money. What shall we compare?', 'Main bilkul theek hun, shukriya! Paise bachane mein madad ke liye tayyar. Kya compare karna hai?'),
      identity: () => T(lang, 'I\'m **Albert**, the AI assistant of SmartCompare. I answer from live site data and a trusted knowledge base, in English and Roman Urdu.', 'Main **Albert** hun, SmartCompare ka AI assistant. Main live site data aur trusted knowledge base se jawab deta hun, English aur Roman Urdu mein.'),
      creator: () => T(lang, 'I was built by the SmartCompare team as a BSCS Final Year Project (2023-2027).', 'Mujhe SmartCompare team ne BSCS Final Year Project (2023-2027) ke tor par banaya hai.'),
      capabilities: () => T(lang, 'I can:\n• Answer almost any question (general knowledge, study, tech, daily life)\n• Explain tech terms: "What is OLED?", "SSD vs HDD", "What to check when buying a laptop"\n• Recommend products by budget and use, and compare two products\n• Show prices, specs and the cheapest store\n• Explain how to compare by **name, links (2-3) or photo**\n• Calculate discounts, percentages, units and currency, and tell the time', 'Main ye kar sakta hun:\n• Taqreeban har sawal ka jawab (aam maloomat, parhai, tech, rozmarra)\n• Tech lafz samjhana: "OLED kya hota hai?", "SSD vs HDD", "Laptop khareedte waqt kya dekhein"\n• Budget aur zaroorat ke hisab se product suggest karna aur do products compare karna\n• Price, specs aur sab se sasta store batana\n• **Naam, 2-3 links ya photo** se compare karna samjhana\n• Discount, percentage, units aur currency ka hisab, aur waqt batana'),
      site_about: () => T(lang, '**SmartCompare** compares one product across many stores - Amazon, eBay, Etsy, Shopify and Pakistani shops - and gives each offer a Smart Score (price 35%, rating 30%, reviews 15%, discount 10%, shipping 10%).', '**SmartCompare** ek hi product ko kai stores - Amazon, eBay, Etsy, Shopify aur Pakistani shops - par compare karta hai aur har offer ko Smart Score deta hai (price 35%, rating 30%, reviews 15%, discount 10%, shipping 10%).'),
      platforms: () => T(lang, 'Live comparison works with **Amazon, eBay, Etsy and Shopify**: paste a product link, upload a photo or type a name on the Compare page. Local stores (Daraz, PriceOye, Shophive, Telemart…) are in the catalogue.', '**Amazon, eBay, Etsy aur Shopify** se live comparison hota hai: Compare page par product link paste karein, photo upload karein ya naam likhein. Local stores (Daraz, PriceOye, Shophive, Telemart…) catalogue mein hain.'),
      compare_how: () => T(lang, 'Open any product and press **Compare**, or go to the **Compare** page. You can compare up to 3 products side by side with Smart Scores.', 'Kisi bhi product par **Compare** dabayen ya **Compare** page par jayen. Aap 3 products tak side by side Smart Score ke sath compare kar sakte hain.'),
      link_how: () => T(lang, 'On the **Compare** page open the **Product link** tab and paste **1, 2 or 3 links** (Amazon, eBay, Etsy, Shopify or any shop). With 2-3 links they are put side by side in one comparison table; with one link I also look for the same product on the other stores.', '**Compare** page par **Product link** tab kholein aur **1, 2 ya 3 links** paste karein (Amazon, eBay, Etsy, Shopify ya koi bhi dukaan). 2-3 links hon to woh ek comparison table mein side by side aa jate hain; ek link ho to main wahi product baqi stores par bhi dhoondta hun.'),
      photo_how: () => T(lang, 'On the **Compare** page choose the **Photo** tab and upload a picture of the product. AI recognises it and finds live prices on all stores.', '**Compare** page par **Photo** tab chunein aur product ki tasveer upload karein. AI use pehchan kar tamam stores ki live prices dhoondta hai.'),
      alert_how: () => T(lang, 'Open a product, press **Track price**, set your target price. You\'ll get a notification when it drops. (Free account required.)', 'Product kholein, **Track price** dabayen aur target price likhein. Price girte hi notification milega. (Free account chahiye.)'),
      favorite_how: () => T(lang, 'Press the ❤ on any product to save it. See all in **Dashboard → Favorites**.', 'Kisi bhi product par ❤ dabayen. Sab **Dashboard → Favorites** mein milenge.'),
      account_how: () => T(lang, 'Use **Sign up** (top right) to create a free account. Demo login: user@smartcompare.com / user123.', 'Upar right par **Sign up** se free account banayen. Demo login: user@smartcompare.com / user123.'),
      plan_info: () => T(lang, 'Plans: **Free** (PKR 0), **Basic** (PKR 999/mo), **Premium** (PKR 2,499/mo). Payments run in sandbox (test) mode.', 'Plans: **Free** (PKR 0), **Basic** (PKR 999/mah), **Premium** (PKR 2,499/mah). Payments sandbox (test) mode mein chalti hain.'),
      contact_support: () => T(lang, 'Use the **Contact** page - messages reach our admin panel. Email: hello@smartcompare.pk', '**Contact** page istemal karein - paigham admin panel tak pohanchta hai. Email: hello@smartcompare.pk'),
      theme_how: () => T(lang, 'Use the ☀/🌙 button in the top bar for light/dark mode, and the 📱 button to switch between **mobile, tablet and desktop** layouts.', 'Upar bar mein ☀/🌙 button se light/dark mode, aur 📱 button se **mobile, tablet aur desktop** layout badlein.'),
      privacy: () => T(lang, 'Passwords are hashed (scrypt) and sessions use secure HttpOnly cookies. Your data is never sold.', 'Passwords hashed (scrypt) hain aur sessions secure HttpOnly cookies par chalte hain. Tafseel Privacy page par hai.'),
      joke: () => { const j = pick(JOKES); return T(lang, j[0], j[1]); },
      affirm: () => T(lang, 'Great! Tell me what you want to compare or buy.', 'Behtareen! Batayen kya compare ya khareedna hai.'),
      deny: () => T(lang, 'No problem. Ask me anything else!', 'Koi masla nahi. Kuch aur poochein!'),
      compliment: () => T(lang, 'Thank you, that made my day! 😊 Anything else I can compare for you?', 'Shukriya, dil khush ho gaya! 😊 Aur kuch compare karwana hai?'),
      weather: () => T(lang, 'I can\'t check live weather, but I can find you the best umbrella deals! ☔ Ask me about products, prices or comparisons.', 'Main live mausam nahi dekh sakta, magar behtareen deals zaroor dhoond sakta hun! ☔ Products, prices ya comparison poochein.'),
      insult: () => T(lang, 'Sorry I let you down. Tell me what you need and I\'ll try again - or use the Contact page to send feedback.', 'Maazrat. Batayen kya chahiye, main dobara koshish karta hun - ya Contact page par feedback bhejein.'),
    };
    if (!cards.length && ['where_buy', 'cheapest', 'top_rated', 'deals', 'recommend'].includes(I)) return out(I, T(lang, 'My catalogue is empty right now. Use the Compare page to search Amazon, eBay, Etsy and Shopify live by name, link or photo.', 'Abhi meri catalogue khali hai. Compare page par naam, link ya photo se Amazon, eBay, Etsy aur Shopify live check karein.'), { actions: [{ label: T(lang, 'Open Compare', 'Compare kholein'), href: '/compare' }] });
    if (I === 'where_buy' || I === 'cheapest' || I === 'top_rated' || I === 'deals' || I === 'recommend') {
      const sorted = [...cards].sort(I === 'deals' ? (x, y) => y.discount_pct - x.discount_pct : I === 'cheapest' ? (x, y) => x.lowest_pkr - y.lowest_pkr : (x, y) => y.rating - x.rating || y.review_count - x.review_count).slice(0, 4);
      const head = { deals: T(lang, 'Biggest discounts right now:', 'Is waqt sab se bari discounts:'), cheapest: T(lang, 'Most affordable products:', 'Sab se sasti products:'), top_rated: T(lang, 'Top rated products:', 'Sab se zyada rated products:'), where_buy: T(lang, 'Tell me the product name and I\'ll find the cheapest store. Meanwhile, today\'s best deals:', 'Product ka naam batayen, main sab se sasta store dhoondta hun. Filhal behtareen deals:'), recommend: T(lang, 'Tell me your budget and use (e.g. "best laptop under 150k for programming"). Popular picks:', 'Budget aur zaroorat batayen (jaise "150k tak programming ke liye best laptop"). Mashhoor picks:') }[I];
      return out(I, `${head}\n${sorted.map(lines).join('\n')}`, { cards: sorted, ctx: newCtx({ products: sorted.map((c) => c.id) }) });
    }
    if (R[I]) return out(I, R[I](), { confidence: Math.min(0.99, cls.score + 0.2) });
  }

  // 5b) Albert's database-grounded retrieval (site facts + knowledge base).
  //     Runs after the trained intents so exact site questions keep their established answers.
  try {
    const al = await albertAnswer({ message: a.raw, lang, store, knowledge });
    if (al) return out(al.intent, al.reply, { source: 'albert', actions: al.actions || [], confidence: al.confidence ?? 0.72 });
  } catch { /* Albert must never break the chat */ }

  // 6) open-domain: AI (any question) -> Wikipedia -> DuckDuckGo -> honest "I don't know"
  if (llmEnabled()) {
    try { const text = await askAI(a.raw, history, cards); if (text) return out('llm', text, { source: 'llm', confidence: 0.8 }); } catch { /* provider down or out of quota: try the free sources */ }
  }
  const q = wikiQuery(a.norm, a.raw);
  if (q) {
    const wlang = /[\u0600-\u06FF]/.test(a.raw) ? 'ur' : 'en';
    for (const lookup of [() => wikipedia(wlang === 'ur' ? a.raw.replace(/[?؟]/g, '').trim() : q, wlang), () => duckduckgo(q)]) {
      try { const w = await lookup(); if (w) return out('wikipedia', `**${w.title}**\n${w.extract}`, { source: w.source.toLowerCase(), actions: w.url ? [{ label: `${w.source} ↗`, href: w.url, external: true }] : [], confidence: 0.6 }); } catch { /* offline / blocked */ }
    }
  }
  return out('unknown', T(lang, `I could not find a reliable answer to "${a.raw.slice(0, 60)}" offline. I'm strongest at shopping and tech questions (try "What is OLED?", "SSD vs HDD" or "How to compare by link?"). The site admin can switch on my full AI brain with a free key in Admin → API Keys, and then I can answer anything.`, `"${a.raw.slice(0, 60)}" ka bharosemand jawab mujhe offline nahi mila. Main shopping aur tech ke sawalon mein behtar hun (poochein "OLED kya hota hai?", "SSD vs HDD" ya "Link se compare kaise karen?"). Admin → API Keys mein free key laga kar meri poori AI chalu ki ja sakti hai, phir main har sawal ka jawab de sakta hun.`), { confidence: 0.2 });
}
