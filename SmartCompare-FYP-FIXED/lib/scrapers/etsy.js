// Etsy public search-page scraper (no API key). Etsy frequently serves a
// challenge page to bots; when that happens the caller logs a failed scrape.
import { fetchSearchPage, absUrl, stripTags, toNumber, dedupe } from './generic.js';

export const meta = { id: 'etsy', name: 'Etsy', mode: 'public HTML', configured: () => true };

const HOST = 'https://www.etsy.com';

export function parseEtsy(html, pageUrl = `${HOST}/`) {
  const offers = [];
  // 1) JSON-LD ItemList (when Etsy exposes it)
  for (const m of String(html).matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data; try { data = JSON.parse(m[1].trim()); } catch { continue; }
    const queue = [data], seen = new Set();
    while (queue.length) {
      const n = queue.shift(); if (!n || typeof n !== 'object' || seen.has(n)) continue; seen.add(n);
      if (n['@type'] === 'Product' || (Array.isArray(n['@type']) && n['@type'].includes('Product'))) {
        const offer = Array.isArray(n.offers) ? n.offers[0] : n.offers;
        const price = toNumber(offer?.price ?? offer?.lowPrice);
        if (n.name && price > 0) offers.push({
          platform: 'Etsy', title: stripTags(n.name), brand: typeof n.brand === 'string' ? n.brand : n.brand?.name || '',
          image: absUrl(typeof n.image === 'string' ? n.image : n.image?.[0]?.url || n.image?.[0] || '', pageUrl), price,
          currency: offer?.priceCurrency || 'USD', rating: toNumber(n.aggregateRating?.ratingValue) ?? null,
          review_count: parseInt(n.aggregateRating?.reviewCount || 0, 10) || 0, availability: 'in_stock',
          url: absUrl(n.url || pageUrl, pageUrl), seller: offer?.seller?.name || '', condition: 'New', source: 'scrape', source_url: pageUrl, fetched_at: new Date().toISOString(),
        });
      }
      if (n['@graph']) queue.push(n['@graph']);
      // Push itemListElement elements (may be array or single object) onto queue
      const elements = Array.isArray(n.itemListElement) ? n.itemListElement : (n.itemListElement ? [n.itemListElement] : []);
      for (const el of elements) { if (el && !seen.has(el)) queue.push(el); }
    }
  }
  // 2) listing cards in the HTML
  for (const m of String(html).matchAll(/<a[^>]+href="(https?:\/\/www\.etsy\.com\/listing\/(\d+)[^"]*)"[^>]*>([\s\S]{0,1200}?)<\/a>/gi)) {
    const href = m[1], id = m[2], inner = m[3];
    const title = stripTags(inner.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i)?.[1] || inner.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i)?.[1] || inner.match(/title="([^"]+)"/i)?.[1] || '');
    const price = toNumber(stripTags(inner.match(/class="[^"]*currency-value[^"]*"[^>]*>([^<]+)</i)?.[1] || inner.match(/\$[\d.,]+/) || ''));
    const img = inner.match(/<img[^>]+src="([^"]+)"/i)?.[1] || '';
    if (!title || !(price > 0)) continue;
    offers.push({
      platform: 'Etsy', title, brand: '', image: absUrl(img, pageUrl), price, currency: 'USD', rating: null, review_count: 0,
      availability: 'in_stock', url: href, seller: '', condition: 'New', source: 'scrape', source_url: pageUrl, fetched_at: new Date().toISOString(),
    });
    if (offers.length >= 8) break;
  }
  return dedupe(offers).slice(0, 8);
}

export async function search(query) {
  const url = `${HOST}/search?q=${encodeURIComponent(String(query).slice(0, 120))}`;
  const { html, url: finalUrl } = await fetchSearchPage(url, 'etsy');
  return parseEtsy(html, finalUrl);
}