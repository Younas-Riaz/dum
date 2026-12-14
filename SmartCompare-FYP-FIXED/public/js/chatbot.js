// Albert AI chat widget (talks to POST /api/chat – NLP + RAG engine runs on the server)
import { $, html, esc, icon, pkr, actions, forms, S } from './core.js';
import { post } from './api.js';
import { go } from './router.js';

const SS = { get: (k) => { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* blocked */ } } };
const sid = (() => { try { let s = localStorage.getItem('sc.sid'); if (!s) { s = 'w' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); localStorage.setItem('sc.sid', s); } return s; } catch { return 'w' + Date.now().toString(36); } })();
let msgs = SS.get('sc.chat') || [], ctx = SS.get('sc.chatctx') || {}, lang = 'en', busy = false, rec = null;

const WELCOME = { role: 'bot', text: "Hi! I'm **Albert**, your SmartCompare AI assistant 👋\nAsk me anything, in English or Roman Urdu: shopping, site data, tech words, calculations, general knowledge.\n• What is OLED?\n• Most searched comparisons?\n• SSD vs HDD\n• Link se compare kaise karen?", suggestions: ['What is OLED?', 'Most searched comparisons?', 'How to compare by link?', 'Convert 100 usd to pkr'] };

const md = (t) => esc(t)
  .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
  .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>')
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
const bubble = (m) => m.role === 'user'
  ? `<div class="msg user"><div class="bub">${esc(m.text)}</div></div>`
  : `<div class="msg bot"><span class="bot-av">${icon('zap', 15).s}</span><div class="bub">${md(m.text)}
    ${(m.cards || []).length ? `<div class="mcards">${m.cards.map((c) => `<a class="mcard" href="/product/${c.id}"><img src="${esc(c.image)}" alt="" loading="lazy"><span><b>${esc(c.name)}</b><small>${pkr(c.lowest_pkr)} · ★${c.rating}</small></span></a>`).join('')}</div>` : ''}
    ${(m.actions || []).length ? `<div class="macts">${m.actions.map((a) => (a.external ? `<a class="btn xs primary" href="${esc(a.href)}" target="_blank" rel="noopener noreferrer">${esc(a.label)}</a>` : `<a class="btn xs primary" href="${esc(a.href)}">${esc(a.label)}</a>`)).join('')}</div>` : ''}</div></div>`;

function paint() {
  const box = $('#chat-msgs'); if (!box) return;
  box.innerHTML = msgs.map(bubble).join('') + (busy ? '<div class="msg bot"><span class="bot-av">' + icon('zap', 15).s + '</span><div class="bub typing"><i></i><i></i><i></i></div></div>' : '');
  const last = [...msgs].reverse().find((m) => m.role === 'bot');
  $('#chat-sugg').innerHTML = !busy && last?.suggestions ? last.suggestions.map((s) => `<button class="chip" data-action="chat-ask" data-q="${esc(s)}">${esc(s)}</button>`).join('') : '';
  box.scrollTop = box.scrollHeight;
  SS.set('sc.chat', msgs.slice(-40)); SS.set('sc.chatctx', ctx);
}

async function send(text) {
  text = text.trim(); if (!text || busy) return;
  if (!msgs.length) msgs.push(WELCOME);
  msgs.push({ role: 'user', text }); busy = true; paint();
  try {
    const r = await post('/chat', { message: text, session: sid, ctx, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, history: msgs.slice(-9, -1).map((m) => ({ role: m.role, text: m.text })) });
    ctx = r.ctx || {}; lang = r.lang || 'en';
    msgs.push({ role: 'bot', text: r.reply, cards: r.cards, actions: r.actions, suggestions: r.suggestions });
  } catch (e) {
    msgs.push({ role: 'bot', text: e.status === 429 ? 'You are sending messages very fast — please wait a few seconds. 🙂' : 'Sorry, I could not reach the server. Please check your connection and try again.', suggestions: ['Try again'] });
  }
  busy = false; paint();
}

function toggle(open) {
  const chat = $('#chat'), fab = $('#chat-fab'); const show = open ?? chat.hidden;
  chat.hidden = !show; fab.classList.toggle('open', show); fab.setAttribute('aria-expanded', show);
  if (show) { if (!msgs.length) msgs = [WELCOME]; paint(); $('#chat-input').focus(); } else rec?.stop?.();
}

export function initChat() {
  $('#chat-root').innerHTML = `<button id="chat-fab" class="chat-fab" data-action="chat-toggle" aria-label="Open Albert AI Assistant" aria-expanded="false">${icon('chat', 26).s}<span class="pulse"></span></button>
  <section id="chat" class="chat" hidden aria-label="Albert AI Assistant"><header><span class="bot-av lg">${icon('zap', 20).s}</span><div><b>Albert AI Assistant</b><small><i class="dot"></i> Online · grounded in SmartCompare data</small></div><div class="grow"></div><button class="icon-btn" data-action="chat-clear-all" aria-label="Clear chat" title="Clear chat">${icon('trash', 17).s}</button><button class="icon-btn" data-action="chat-toggle" aria-label="Close chat">${icon('x', 18).s}</button></header>
    <div id="chat-msgs" class="chat-msgs" aria-live="polite"></div><div id="chat-sugg" class="chat-sugg"></div>
    <form class="chat-in" data-form="chat" autocomplete="off"><input id="chat-input" placeholder="Ask me anything…" maxlength="500" aria-label="Message"><button type="button" class="icon-btn" id="chat-mic" data-action="chat-mic" aria-label="Speak" hidden>${icon('mic', 18).s}</button><button class="icon-btn send" aria-label="Send">${icon('send', 18).s}</button></form></section>`;
  actions['chat-toggle'] = () => toggle();
  actions['chat-ask'] = (el) => send(el.dataset.q);
  actions['chat-clear-all'] = () => { msgs = [WELCOME]; ctx = {}; paint(); };
  forms.chat = (f) => { const i = f.querySelector('input'); const v = i.value; i.value = ''; send(v); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#chat').hidden) toggle(false); });

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    $('#chat-mic').hidden = false;
    actions['chat-mic'] = (el) => {
      if (rec) { rec.stop(); return; }
      rec = new SR(); rec.lang = lang === 'ur' ? 'ur-PK' : (navigator.language || 'en-US'); rec.interimResults = false;
      rec.onresult = (e) => { const t = e.results[0][0].transcript; $('#chat-input').value = t; send(t); $('#chat-input').value = ''; };
      rec.onend = () => { rec = null; el.classList.remove('rec'); }; rec.onerror = () => { rec = null; el.classList.remove('rec'); };
      el.classList.add('rec'); try { rec.start(); } catch { rec = null; el.classList.remove('rec'); }
    };
  }
}
void html; void go; void S;
