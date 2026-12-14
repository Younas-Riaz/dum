// One interface for several AI providers, so the chatbot can answer ANY question and photo search can recognise products.
// Providers: Google Gemini (free tier), Anthropic Claude, Groq (free tier), OpenRouter, OpenAI.  Keys come from lib/settings.js.
import { fetchJson } from './net.js';
import { cfg } from './settings.js';

const OPENAI_COMPAT = {
  groq: { key: 'GROQ_API_KEY', base: 'https://api.groq.com/openai/v1', model: () => cfg('GROQ_MODEL') || 'llama-3.3-70b-versatile' },
  openrouter: { key: 'OPENROUTER_API_KEY', base: 'https://openrouter.ai/api/v1', model: () => cfg('OPENROUTER_MODEL') || 'meta-llama/llama-3.3-70b-instruct:free' },
  openai: { key: 'OPENAI_API_KEY', base: 'https://api.openai.com/v1', model: () => cfg('OPENAI_MODEL') || 'gpt-4o-mini' },
};
const KEYS = { anthropic: 'ANTHROPIC_API_KEY', gemini: 'GEMINI_API_KEY', ...Object.fromEntries(Object.entries(OPENAI_COMPAT).map(([k, v]) => [k, v.key])) };
const ORDER = ['gemini', 'anthropic', 'groq', 'openrouter', 'openai'];
const CAN_SEE = new Set(['gemini', 'anthropic', 'openai']);

/** which provider will be used right now (null = no AI key configured) */
export function activeProvider({ vision = false } = {}) {
  const want = (cfg('AI_PROVIDER') || 'auto').toLowerCase();
  const ok = (p) => !!cfg(KEYS[p]) && (!vision || CAN_SEE.has(p));
  if (want !== 'auto' && KEYS[want] && ok(want)) return want;
  return ORDER.find(ok) || null;
}
export const llmEnabled = () => !!activeProvider();
export const visionEnabled = () => !!activeProvider({ vision: true });

/** make a valid alternating user/assistant list that starts with the user */
function tidy(messages) {
  const out = [];
  for (const m of messages) {
    const role = m.role === 'assistant' || m.role === 'bot' ? 'assistant' : 'user', content = String(m.content ?? m.text ?? '').slice(0, 2000);
    if (!content) continue;
    if (out.length && out[out.length - 1].role === role) out[out.length - 1].content += `\n${content}`; else out.push({ role, content });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

/** Ask the model a question. Returns text (or throws). */
export async function chat({ system = '', messages, maxTokens = 700, provider = activeProvider() }) {
  if (!provider) throw new Error('No AI key configured');
  const msgs = tidy(messages), key = cfg(KEYS[provider]);
  if (provider === 'gemini') {
    const model = cfg('GEMINI_MODEL') || 'gemini-2.5-flash-lite';
    const d = await fetchJson(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', timeout: 25000, headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: { systemInstruction: { parts: [{ text: system }] }, contents: msgs.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })), generationConfig: { maxOutputTokens: maxTokens } },
    });
    return (d.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
  }
  if (provider === 'anthropic') {
    const d = await fetchJson('https://api.anthropic.com/v1/messages', {
      method: 'POST', timeout: 25000, headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: { model: cfg('ANTHROPIC_CHAT_MODEL') || 'claude-haiku-5-5', max_tokens: maxTokens, system, messages: msgs },
    });
    return (d.content || []).map((c) => c.text || '').join('').trim();
  }
  const p = OPENAI_COMPAT[provider];
  const d = await fetchJson(`${p.base}/chat/completions`, {
    method: 'POST', timeout: 25000, headers: { Authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: { model: p.model(), max_tokens: maxTokens, messages: [{ role: 'system', content: system }, ...msgs] },
  });
  return String(d.choices?.[0]?.message?.content || '').trim();
}

/** Ask a question about an image (base64). */
export async function vision({ system = '', prompt, mime, data, maxTokens = 400, provider = activeProvider({ vision: true }) }) {
  if (!provider) throw new Error('No AI key configured for photo recognition');
  const key = cfg(KEYS[provider]);
  if (provider === 'gemini') {
    const model = cfg('GEMINI_MODEL') || 'gemini-2.5-flash-lite';
    const d = await fetchJson(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', timeout: 30000, headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ inline_data: { mime_type: mime, data } }, { text: prompt }] }], generationConfig: { maxOutputTokens: maxTokens } },
    });
    return (d.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
  }
  if (provider === 'anthropic') {
    const d = await fetchJson('https://api.anthropic.com/v1/messages', {
      method: 'POST', timeout: 30000, headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: { model: cfg('ANTHROPIC_VISION_MODEL') || 'claude-sonnet-5-5', max_tokens: maxTokens, system, messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: mime, data } }, { type: 'text', text: prompt }] }] },
    });
    return (d.content || []).map((c) => c.text || '').join('').trim();
  }
  const p = OPENAI_COMPAT[provider];
  const d = await fetchJson(`${p.base}/chat/completions`, {
    method: 'POST', timeout: 30000, headers: { Authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: { model: p.model(), max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:${mime};base64,${data}` } }] }] },
  });
  return String(d.choices?.[0]?.message?.content || '').trim();
}

export const ping = async () => (await chat({ system: 'Reply with the single word OK.', messages: [{ role: 'user', content: 'ping' }], maxTokens: 20 })) || 'OK';
