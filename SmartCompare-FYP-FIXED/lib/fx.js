// Approximate currency conversion to PKR (static table, override with FX_RATES env JSON)
const DEFAULT = { PKR: 1, USD: 280, EUR: 305, GBP: 360, AED: 76, SAR: 75, INR: 3.35, CAD: 205, AUD: 185, CNY: 39, JPY: 1.85, TRY: 8.5 };
import { cfg } from './settings.js';
let last = '', cached = DEFAULT;
function current() {
  const raw = cfg('FX_RATES');
  if (raw !== last) { last = raw; try { cached = { ...DEFAULT, ...(raw ? JSON.parse(raw) : {}) }; } catch { cached = DEFAULT; } }
  return cached;
}
export const RATES = new Proxy({}, { get: (_, k) => current()[k], has: (_, k) => k in current(), ownKeys: () => Reflect.ownKeys(current()), getOwnPropertyDescriptor: (_, k) => ({ value: current()[k], enumerable: true, configurable: true }) });
export function toPKR(amount, currency = 'PKR') {
  const r = current()[String(currency || 'PKR').toUpperCase()];
  return Math.round(Number(amount || 0) * (r || 1));
}
export function convert(amount, from, to) {
  const a = current()[String(from).toUpperCase()] || 1, b = current()[String(to).toUpperCase()] || 1;
  return (Number(amount) * a) / b;
}
export const knownCurrency = (c) => Object.prototype.hasOwnProperty.call(current(), String(c).toUpperCase());
