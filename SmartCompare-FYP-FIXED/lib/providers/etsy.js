// Etsy Open API v3 (api key). Docs: developer.etsy.com
import { fetchJson } from '../net.js';
import { cfg } from '../settings.js';

const KEY = () => cfg('ETSY_API_KEY'), SECRET = () => cfg('ETSY_SHARED_SECRET');
export const meta = { id: 'etsy', name: 'Etsy', configured: () => !!KEY(), mode: 'Open API v3' };

// Etsy documents the header as "keystring:shared_secret"; fall back to bare keystring if rejected.
async function api(path) {
  const forms = SECRET() ? [`${KEY()}:${SECRET()}`, KEY()] : [KEY()];
  let lastErr;
  for (const k of forms) {
    try { return await fetchJson(`https://openapi.etsy.com/v3/application${path}`, { headers: { 'x-api-key': k } }); }
    catch (e) { lastErr = e; if (e.status !== 403 && e.status !== 401) throw e; }
  }
  throw lastErr;
}

export function mapListing(l) {
  const img = l.images?.[0];
  const price = l.price?.amount != null ? l.price.amount / (l.price.divisor || 100) : 0;
  return {
    platform: 'Etsy', title: String(l.title || '').replace(/&#39;/g, "'").replace(/&amp;/g, '&'), brand: '', description: String(l.description || '').slice(0, 400),
    image: img?.url_570xN || img?.url_fullxfull || img?.url_170x135 || '', price, currency: l.price?.currency_code || 'USD',
    url: l.url || `https://www.etsy.com/listing/${l.listing_id}`, external_id: String(l.listing_id || ''), seller: l.shop_id ? `Etsy shop #${l.shop_id}` : '',
    availability: l.state && l.state !== 'active' ? 'out_of_stock' : l.quantity === 0 ? 'out_of_stock' : l.quantity > 0 && l.quantity < 5 ? 'limited' : 'in_stock',
    rating: null, review_count: Number(l.num_favorers) || 0,
  };
}

export async function search(q) {
  const d = await api(`/listings/active?keywords=${encodeURIComponent(q)}&limit=8&includes=Images`);
  return (d.results || []).map(mapListing).filter((o) => o.price > 0);
}

export const parseUrl = (raw) => raw.match(/\/listing\/(\d+)/)?.[1] || null;

export async function fetchByUrl(raw) {
  const id = parseUrl(raw);
  if (!id) throw new Error('Could not find the Etsy listing number in that link.');
  return mapListing(await api(`/listings/${id}?includes=Images`));
}

export const ping = async () => { const n = (await search('test')).length; return `Etsy key OK (${n} test results)`; };
