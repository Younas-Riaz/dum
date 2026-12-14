// eBay public search-page scraper (no API key).
import { fetchSearchPage, absUrl, stripTags, toNumber, dedupe } from './generic.js';
import { cfg } from '../settings.js';

export const meta = { id: 'ebay', name: 'eBay', mode: 'public HTML', configured: () => true };

const host = () => (cfg('EBAY_MARKETPLACE') === 'EBAY_GB' ? 'www.ebay.co.uk' : cfg('EBAY_MARKETPLACE') === 'EBAY_DE' ? 'www.ebay.de' : 'www.ebay.com');

export function parseEbay(html, pageUrl = `https://${host()}/`) {
  const offers = [];
  const blocks = String(html).split(/<li[^>]+class="[^"]*s-item(?:\s|")/i).slice(1);
  for (const b of blocks) {
    const title = stripTags(b.match(/<div[^>]+class="[^"]*s-item__title[^"]*"[^>]*>([\s\S]*?)<\/div>/i)?.[1] || b.match(/<span[^>]+role="heading"[^>]*>([\s\S]*?)<\/span>/i)?.[1] || '');
    if (!title || /shop on ebay/i.test(title)) continue;
    const href = b.match(/<a[^>]+class="[^"]*s-item__link[^"]*"[^>]+href="([^"]+)"/i)?.[1] || b.match(/<a[^>]+href="(https?:\/\/[^"]*\/itm\/[^"]+)"/i)?.[1] || '';
    const img = b.match(/<img[^>]+class="[^"]*s-item__image-img[^"]*"[^>]+src="([^"]+)"/i)?.[1] || b.match(/<img[^>]+src="([^"]+)"[^>]+class="[^"]*s-item__image"(i)?>[^>]*>/i)?.[1] || '';
    const priceTxt = stripTags(b.match(/<span[^>]+class="[^"]*s-item__price[^"]*"[^>]*>([\s\S]*?)<\/span>/i)?.[1] || '');
    const price = toNumber(priceTxt);
    const seller = stripTags(b.match(/class="[^"]*s-item__seller-info-text[^"]*"[^>]*>([\s\S]*?)<\/span>/i)?.[1] || b.match(/class="[^"]*s-item__etrs-text[^"]*"[^>]*>([\s\S]*?)<\/span>/i)?.[1] || '');
    const condition = stripTags(b.match(/class="[^"]*SECONDARY_INFO[^"]*"[^>]*>([\s\S]*?)<\/span>/i)?.[1] || '');
    if (!href || !(price > 0)) continue;
    const currency = /\u00a3|GBP/.test(priceTxt) ? 'GBP' : /\u20ac|EUR/.test(priceTxt) ? 'EUR' : /AU \$/.test(priceTxt) ? 'AUD' : 'USD';
    offers.push({
      platform: 'eBay', title, brand: '', image: absUrl(img, pageUrl), price, currency,
      rating: null, review_count: 0, availability: /sold\s*out|out of stock/i.test(b) ? 'out_of_stock' : 'in_stock',
      url: absUrl(href, pageUrl), seller, condition: condition || 'New', source: 'scrape', source_url: pageUrl, fetched_at: new Date().toISOString(),
    });
  }
  return dedupe(offers).slice(0, 8);
}

export async function search(query) {
  const url = `https://${host()}/sch/i.html?_nkw=${encodeURIComponent(String(query).slice(0, 120))}&_sacat=0`;
  const { html, url: finalUrl } = await fetchSearchPage(url, 'ebay');
  return parseEbay(html, finalUrl);
}