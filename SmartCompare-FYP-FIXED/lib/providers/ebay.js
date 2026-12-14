// eBay Browse API (OAuth client-credentials). Docs: developer.ebay.com/api-docs/buy/browse
import { fetchJson } from '../net.js';
import { cfg } from '../settings.js';
import { toNumber } from './generic.js';

const ID = () => cfg('EBAY_CLIENT_ID'), SECRET = () => cfg('EBAY_CLIENT_SECRET');
const MARKET = () => cfg('EBAY_MARKETPLACE') || 'EBAY_US';
export const meta = { id: 'ebay', name: 'eBay', configured: () => !!(ID() && SECRET()), mode: 'Browse API' };

let tok = null;
async function token() {
  if (tok && tok.id === ID() && tok.exp > Date.now() + 60_000) return tok.value;
  const basic = Buffer.from(`${ID()}:${SECRET()}`).toString('base64');
  const d = await fetchJson('https://api.ebay.com/identity/v1/oauth2/token', {
    method: 'POST', headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials&scope=' + encodeURIComponent('https://api.ebay.com/oauth/api_scope'),
  });
  tok = { id: ID(), value: d.access_token, exp: Date.now() + (d.expires_in || 7200) * 1000 };
  return tok.value;
}
const api = async (path) => fetchJson(`https://api.ebay.com/buy/browse/v1${path}`, { headers: { Authorization: `Bearer ${await token()}`, 'X-EBAY-C-MARKETPLACE-ID': MARKET() } });

export function mapItem(i) {
  const ship = i.shippingOptions?.[0]?.shippingCost;
  const shipVal = toNumber(ship?.value);
  const status = i.estimatedAvailabilities?.[0]?.estimatedAvailabilityStatus;
  return {
    platform: 'eBay', title: i.title, brand: i.brand || '', image: i.image?.imageUrl || i.thumbnailImages?.[0]?.imageUrl || '',
    price: toNumber(i.price?.value) || 0, currency: i.price?.currency || 'USD', original_price: toNumber(i.marketingPrice?.originalPrice?.value) || 0,
    url: i.itemWebUrl || '', seller: i.seller?.username ? `${i.seller.username}${i.seller.feedbackPercentage ? ` (${i.seller.feedbackPercentage}%)` : ''}` : '',
    condition: i.condition || '', shipping: shipVal === 0 ? 'Free' : shipVal ? `${ship.currency || ''} ${shipVal}`.trim() : '—',
    availability: status === 'OUT_OF_STOCK' ? 'out_of_stock' : status === 'LIMITED_STOCK' ? 'limited' : 'in_stock', external_id: String(i.legacyItemId || i.itemId || ''),
    rating: null,
  };
}

export async function search(q) {
  const d = await api(`/item_summary/search?q=${encodeURIComponent(q)}&limit=8`);
  return (d.itemSummaries || []).map(mapItem).filter((o) => o.price > 0);
}

export const parseUrl = (raw) => raw.match(/\/itm\/(?:[^/?#]+\/)?(\d{9,14})/)?.[1] || null;

export async function fetchByUrl(raw) {
  const id = parseUrl(raw);
  if (!id) throw new Error('Could not find the eBay item number in that link.');
  return mapItem(await api(`/item/get_item_by_legacy_id?legacy_item_id=${id}`));
}

export const ping = async () => { const n = (await search('test')).length; return `eBay login OK (${n} test results)`; };
