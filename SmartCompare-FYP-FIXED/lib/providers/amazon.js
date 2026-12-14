// Amazon Creators API (replacement of the retired PA-API 5).
// Docs: affiliate-program.amazon.com/creatorsapi/docs
import { fetchJson } from '../net.js';
import { cfg } from '../settings.js';

const env = (k) => cfg(k) || '';
const CONFIGURED = () => !!(env('AMAZON_CREATORS_CLIENT_ID') && env('AMAZON_CREATORS_CLIENT_SECRET') && env('AMAZON_PARTNER_TAG'));
export const meta = { id: 'amazon', name: 'Amazon', configured: CONFIGURED, mode: 'Creators API' };

const TOKEN_HOST = { '3.1': 'api.amazon.com', '3.2': 'api.amazon.co.uk', '3.3': 'api.amazon.co.jp' };
const marketplace = () => env('AMAZON_MARKETPLACE') || 'www.amazon.com';

let tok = null;
async function token() {
  if (tok && tok.id === env('AMAZON_CREATORS_CLIENT_ID') && tok.exp > Date.now() + 60_000) return tok.value;
  const host = TOKEN_HOST[env('AMAZON_CREATORS_VERSION') || '3.1'] || TOKEN_HOST['3.1'];
  const d = await fetchJson(`https://${host}/auth/o2/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: { grant_type: 'client_credentials', client_id: env('AMAZON_CREATORS_CLIENT_ID'), client_secret: env('AMAZON_CREATORS_CLIENT_SECRET'), scope: 'creatorsapi::default' },
  });
  tok = { id: env('AMAZON_CREATORS_CLIENT_ID'), value: d.access_token, exp: Date.now() + (d.expires_in || 3600) * 1000 };
  return tok.value;
}

async function call(op, payload) {
  return fetchJson(`https://creatorsapi.amazon/catalog/v1/${op}`, {
    method: 'POST', headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json', 'x-marketplace': marketplace() },
    body: { ...payload, partnerTag: env('AMAZON_PARTNER_TAG'), marketplace: marketplace() },
  });
}

const FULL = ['images.primary.large', 'itemInfo.title', 'itemInfo.byLineInfo', 'offersV2.listings.price', 'offersV2.listings.availability', 'offersV2.listings.merchantInfo', 'customerReviews.count', 'customerReviews.starRating'];
const MIN = ['images.primary.large', 'itemInfo.title', 'offersV2.listings.price'];

export function mapItem(i) {
  const l = i.offersV2?.listings?.find((x) => x.isBuyBoxWinner) || i.offersV2?.listings?.[0];
  const money = l?.price?.money;
  const sb = l?.price?.savingBasis?.money?.amount;
  const type = l?.availability?.type;
  const stars = i.customerReviews?.starRating;
  return {
    platform: 'Amazon', title: i.itemInfo?.title?.displayValue || '', brand: i.itemInfo?.byLineInfo?.brand?.displayValue || '',
    image: i.images?.primary?.large?.url || i.images?.primary?.medium?.url || '', price: Number(money?.amount) || 0, currency: money?.currency || 'USD',
    original_price: Number(sb) > Number(money?.amount) ? Number(sb) : 0, url: i.detailPageURL || (i.asin ? `https://${marketplace()}/dp/${i.asin}` : ''),
    seller: l?.merchantInfo?.name || '', external_id: i.asin || '',
    availability: type === 'OUT_OF_STOCK' || type === 'UNAVAILABLE' ? 'out_of_stock' : type === 'IN_STOCK_SCARCE' ? 'limited' : l ? 'in_stock' : 'out_of_stock',
    rating: Number(stars?.value ?? stars) || null, review_count: Number(i.customerReviews?.count) || 0,
  };
}

async function withFallback(op, payload) {
  try { return await call(op, { ...payload, resources: FULL }); }
  catch (e) { if (e.status === 400) return call(op, { ...payload, resources: MIN }); throw e; }   // some resources may be unavailable for an account
}

export async function search(q) {
  const d = await withFallback('searchItems', { keywords: q });
  return (d.searchResult?.items || d.itemsResult?.items || []).slice(0, 8).map(mapItem).filter((o) => o.price > 0);
}

export const parseUrl = (raw) => raw.match(/(?:\/dp\/|\/gp\/product\/|\/gp\/aw\/d\/|\/d\/)([A-Z0-9]{10})(?:[/?#]|$)/i)?.[1]?.toUpperCase() || null;

export async function fetchByUrl(raw) {
  const asin = parseUrl(raw);
  if (!asin) throw new Error('Could not find the Amazon ASIN in that link.');
  const d = await withFallback('getItems', { itemIds: [asin], itemIdType: 'ASIN' });
  const item = d.itemsResult?.items?.[0];
  if (!item) throw new Error('Amazon returned no item for that ASIN.');
  return mapItem(item);
}

/** used by Admin → API Keys → Test connection */
export const ping = async () => { await token(); return 'Amazon Creators API login OK'; };
