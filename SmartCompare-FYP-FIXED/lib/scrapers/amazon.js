// Amazon public search-page scraper (no API key). Amazon often blocks bots;
// when it does we return an empty list and the caller records a failed scrape log.
import { fetchSearchPage, absUrl, stripTags, decode, toNumber, dedupe } from './generic.js';
import { cfg } from '../settings.js';

export const meta = { id: 'amazon', name: 'Amazon', mode: 'public HTML', configured: () => true };

const host = () => (cfg('AMAZON_MARKETPLACE') || 'www.amazon.com').replace(/^https?:\/\//, '').replace(/\/.*$/, '');

/** Parse one Amazon search-results HTML page into offers. Exported for unit tests. */
export function parseAmazon(html, pageUrl = `https://${host()}/`) {
  const offers = [];
  const blocks = String(html).split(/data-component-type="s-search-result"/i).slice(1);
  for (const b of blocks) {
    const asin = b.match(/\bdata-asin="([A-Z0-9]{8,14})"/i)?.[1] || b.match(/\/dp\/([A-Z0-9]{8,14})/i)?.[1] || '';
    const href = b.match(/<a[^>]+href="([^"]*\/(?:dp|gp\/product)\/[^"]+)"/i)?.[1] || (asin ? `/dp/${asin}` : '');
    const img = b.match(/<img[^>]+class="[^"]*s-image[^"]*"[^>]+src="([^"]+)"/i)?.[1] || b.match(/<img[^>]+src="([^"]+)"[^>]+class="[^"]*s-image/i)?.[1] || '';
    const title = stripTags(
      b.match(/<h2[^>]+aria-label="([^"]+)"/i)?.[1] ||
      b.match(/<h2[^>]*class="[^"]*a-size-medium[^"]*"[^>]*>([\s\S]*?)<\/h2>/i)?.[1] ||
      b.match(/<h2[^>]*>[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>[\s\S]*?<\/h2>/i)?.[1] ||
      b.match(/<span[^>]+class="[^"]*a-size-(?:medium|base-plus|large)[^"]*"[^>]*>([\s\S]*?)<\/span>/i)?.[1] ||
      ''
    ).replace(/^Sponsored(?: Ad)?\s*[-–—]\s*/i, '');
    const brand = stripTags(b.match(/<h2[^>]*class="[^"]*a-size-mini[^"]*"[^>]*>([\s\S]*?)<\/h2>/i)?.[1] || '');
    const symbol = b.match(/<span[^>]+class="[^"]*a-price-symbol[^"]*"[^>]*>([^<]+)/i)?.[1] || '';
    const whole = b.match(/<span[^>]+class="[^"]*a-price-whole[^"]*"[^>]*>([\d.,]+)/i)?.[1] || '';
    const fraction = b.match(/<span[^>]+class="[^"]*a-price-fraction[^"]*"[^>]*>(\d{1,2})/i)?.[1] || '';
    const priceTxt = b.match(/<span[^>]+class="[^"]*a-offscreen[^"]*"[^>]*>([^<]+)<\/span>/i)?.[1]
      || (whole ? `${symbol}${whole}${fraction ? `.${fraction}` : ''}` : '')
      || stripTags(b.match(/<span[^>]+class="[^"]*(?:a-color-price|a-price)[^"]*"[^>]*>([\s\S]{0,80}?)<\/span>/i)?.[1] || '');
    const price = toNumber(priceTxt);
    const rating = toNumber(b.match(/([0-5](?:\.\d)?)\s+out of 5 stars/i)?.[1] ?? b.match(/<span[^>]+class="[^"]*a-icon-alt[^"]*"[^>]*>([^<]+)<\/span>/i)?.[1]);
    const reviews = parseInt(String(b.match(/([\d,]+)\s+(?:ratings|reviews)/i)?.[1] || b.match(/aria-label="([\d,]+) ratings?"/i)?.[1] || '0').replace(/,/g, ''), 10) || 0;
    if (!title || !(price > 0)) continue;
    const curText = `${priceTxt} ${symbol}`;
    const currency = /\u20ac|EUR/.test(curText) ? 'EUR' : /\u00a3|GBP/.test(curText) ? 'GBP' : /\u20b9|INR/.test(curText) ? 'INR' : /Rs\.?|PKR|\u20a8/.test(curText) ? 'PKR' : /C\$|CAD/.test(curText) ? 'CAD' : /A\$|AUD/.test(curText) ? 'AUD' : 'USD';
    offers.push({
      platform: 'Amazon', title, brand, image: absUrl(img, pageUrl), price, currency,
      rating: rating && rating <= 5 ? rating : null, review_count: reviews,
      availability: /out of stock|currently unavailable/i.test(b) ? 'out_of_stock' : 'in_stock',
      url: absUrl(href, pageUrl), seller: stripTags(b.match(/Sold by\s*<[^>]*>([^<]+)/i)?.[1] || 'Amazon'),
      condition: '',
      source: 'scrape', source_url: pageUrl, fetched_at: new Date().toISOString(),
    });
  }
  return dedupe(offers).slice(0, 8);
}

export async function search(query) {
  const url = `https://${host()}/s?k=${encodeURIComponent(String(query).slice(0, 120))}`;
  // Amazon sometimes serves a variant of the results page without prices.
  // Retry politely, but stay inside the serverless time budget.
  const started = Date.now();
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt && Date.now() - started > 18_000) break;
    try {
      const { html, url: finalUrl } = await fetchSearchPage(url, 'amazon', { timeout: 7000 });
      const offers = parseAmazon(html, finalUrl);
      if (offers.length) return offers;
      lastError = new Error('Amazon search page returned no parseable product offers with prices. An official Creators API key may be required.');
    } catch (e) {
      lastError = e;
      // Retry transient failures, but preserve the final reason for the UI/admin logs.
    }
  }
  if (lastError) throw lastError;
  return [];
}