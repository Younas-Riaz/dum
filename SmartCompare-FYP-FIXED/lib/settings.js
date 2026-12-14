// Configuration: API keys & options.   Priority:  Admin panel (database, encrypted)  >  environment variable  >  config/api-keys.js
import crypto from 'node:crypto';
import { authSecret } from './auth.js';
import fileKeys from '../config/api-keys.js';

export const GROUPS = [
  { id: 'ai', title: 'AI chatbot & photo search', help: 'Gives Albert AI Assistant the ability to answer ANY question and recognise products from photos. Pick one provider. Google Gemini has a free tier (aistudio.google.com/apikey).' },
  { id: 'amazon', title: 'Amazon (Creators API)', help: 'Needs an Amazon Associates account. Associates Central → Tools → Creators API. The old PA-API 5 no longer works.' },
  { id: 'ebay', title: 'eBay (Browse API)', help: 'developer.ebay.com → Application Keys → Production keyset.' },
  { id: 'etsy', title: 'Etsy (Open API v3)', help: 'etsy.com/developers → Create a new app → copy the Keystring (and Shared secret if shown).' },
  { id: 'shopify', title: 'Shopify', help: 'No key needed. Product links from any Shopify store work. List the stores below to also search them by product name.' },
  { id: 'general', title: 'General', help: '' },
];

export const DEFS = [
  { name: 'AI_PROVIDER', group: 'ai', label: 'Provider', options: ['auto', 'gemini', 'anthropic', 'groq', 'openrouter', 'openai'], help: 'auto = the first provider that has a key' },
  { name: 'GEMINI_API_KEY', group: 'ai', label: 'Google Gemini key (free tier)', secret: true },
  { name: 'GEMINI_MODEL', group: 'ai', label: 'Gemini model', placeholder: 'gemini-2.5-flash-lite' },
  { name: 'ANTHROPIC_API_KEY', group: 'ai', label: 'Anthropic (Claude) key', secret: true },
  { name: 'ANTHROPIC_CHAT_MODEL', group: 'ai', label: 'Claude chat model', placeholder: 'claude-haiku-5-5' },
  { name: 'ANTHROPIC_VISION_MODEL', group: 'ai', label: 'Claude photo model', placeholder: 'claude-sonnet-5-5' },
  { name: 'GROQ_API_KEY', group: 'ai', label: 'Groq key (free tier)', secret: true },
  { name: 'GROQ_MODEL', group: 'ai', label: 'Groq model', placeholder: 'llama-3.3-70b-versatile' },
  { name: 'OPENROUTER_API_KEY', group: 'ai', label: 'OpenRouter key', secret: true },
  { name: 'OPENROUTER_MODEL', group: 'ai', label: 'OpenRouter model', placeholder: 'meta-llama/llama-3.3-70b-instruct:free' },
  { name: 'OPENAI_API_KEY', group: 'ai', label: 'OpenAI key', secret: true },
  { name: 'OPENAI_MODEL', group: 'ai', label: 'OpenAI model', placeholder: 'gpt-4o-mini' },
  { name: 'AMAZON_CREATORS_CLIENT_ID', group: 'amazon', label: 'Credential ID (client id)', secret: true },
  { name: 'AMAZON_CREATORS_CLIENT_SECRET', group: 'amazon', label: 'Credential secret', secret: true },
  { name: 'AMAZON_PARTNER_TAG', group: 'amazon', label: 'Partner (store) tag', placeholder: 'yourtag-20' },
  { name: 'AMAZON_CREATORS_VERSION', group: 'amazon', label: 'Credential version', options: ['3.1', '3.2', '3.3'], help: '3.1 = US/CA/MX/BR · 3.2 = EU/UK/IN/AE · 3.3 = JP/SG/AU' },
  { name: 'AMAZON_MARKETPLACE', group: 'amazon', label: 'Marketplace', placeholder: 'www.amazon.com' },
  { name: 'EBAY_CLIENT_ID', group: 'ebay', label: 'App ID (client id)', secret: true },
  { name: 'EBAY_CLIENT_SECRET', group: 'ebay', label: 'Cert ID (client secret)', secret: true },
  { name: 'EBAY_MARKETPLACE', group: 'ebay', label: 'Marketplace', placeholder: 'EBAY_US' },
  { name: 'ETSY_API_KEY', group: 'etsy', label: 'API keystring', secret: true },
  { name: 'ETSY_SHARED_SECRET', group: 'etsy', label: 'Shared secret (optional)', secret: true },
  { name: 'SHOPIFY_STORES', group: 'shopify', label: 'Stores to search (comma separated)', placeholder: 'allbirds.com, gymshark.com' },
  { name: 'FX_RATES', group: 'general', label: 'Currency rates to PKR (JSON, optional)', placeholder: '{"USD":280,"EUR":305}' },
];
const BY_NAME = Object.fromEntries(DEFS.map((d) => [d.name, d]));

let cache = {}, loadedAt = 0;
const aesKey = () => crypto.createHash('sha256').update(`sc-settings-v1:${authSecret()}`).digest();

export function encrypt(plain) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', aesKey(), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return `enc1:${Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64')}`;
}
export function decrypt(s) {
  try {
    if (!String(s).startsWith('enc1:')) return String(s);
    const b = Buffer.from(s.slice(5), 'base64'), d = crypto.createDecipheriv('aes-256-gcm', aesKey(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch { return ''; }               // AUTH_SECRET changed -> the stored key cannot be read; treat as not set
}

/** load admin-saved settings (cached 30 s per server instance) */
export async function refreshSettings(store, force = false) {
  if (!force && Date.now() - loadedAt < 30_000) return;
  const next = {};
  for (const r of await store.settingsAll()) { const v = decrypt(r.value); if (v) next[r.name] = v; }
  cache = next; loadedAt = Date.now();
}

/** read one setting: admin panel > env > config file */
export const cfg = (name) => cache[name] || process.env[name] || fileKeys[name] || '';
export const cfgSource = (name) => (cache[name] ? 'admin' : process.env[name] ? 'env' : fileKeys[name] ? 'file' : 'none');

/** save from the admin panel. '' / undefined = leave unchanged, null or '__delete__' = remove the saved value */
export async function saveSettings(store, values) {
  let changed = 0;
  for (const [name, val] of Object.entries(values || {})) {
    const def = BY_NAME[name]; if (!def) continue;
    if (val === null || val === '__delete__') { await store.settingDelete(name); delete cache[name]; changed++; }
    else if (typeof val === 'string' && val.trim()) {
      const clean = val.trim().slice(0, 600);
      if (def.options && !def.options.includes(clean)) continue;
      await store.settingSet(name, def.secret ? encrypt(clean) : clean); cache[name] = clean; changed++;
    }
  }
  loadedAt = Date.now();
  return changed;
}

/** description of every setting for the admin page (secrets are never returned, only the last 4 characters) */
export function describeSettings() {
  return DEFS.map((d) => {
    const v = cfg(d.name), src = cfgSource(d.name);
    return { name: d.name, group: d.group, label: d.label, secret: !!d.secret, options: d.options || null, placeholder: d.placeholder || '', help: d.help || '', source: src, set: !!v, value: d.secret ? '' : v, masked: d.secret && v ? (v.length >= 12 ? `••••${v.slice(-4)}` : '••••••••') : '' };
  });
}
