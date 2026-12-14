// Shared test setup: env keys + mocked external stores (no network needed)
import dns from 'node:dns/promises';
process.env.AUTH_SECRET = 'test-secret';
process.env.AMAZON_CREATORS_CLIENT_ID = 'cid'; process.env.AMAZON_CREATORS_CLIENT_SECRET = 'sec'; process.env.AMAZON_PARTNER_TAG = 'tag-20';
process.env.EBAY_CLIENT_ID = 'eid'; process.env.EBAY_CLIENT_SECRET = 'esec';
process.env.ETSY_API_KEY = 'ekey'; process.env.SHOPIFY_STORES = 'demo-store.com';
process.env.SC_NO_RATE_LIMIT = '1';
process.env.VERCEL = '1';
process.env.SC_DB_FILE = ':memory:';                      // in-memory DB, no files written

dns.lookup = async () => [{ address: '93.184.216.34', family: 4 }];   // pretend every host is public
const NO_DOMAIN = (d) => /nonexistentdomain|\.invalid$/.test(d);
dns.resolveMx = async (d) => { if (NO_DOMAIN(d)) throw Object.assign(new Error('NXDOMAIN'), { code: 'ENOTFOUND' }); return [{ exchange: `mx.${d}`, priority: 10 }]; };
dns.resolve4 = async (d) => { if (NO_DOMAIN(d)) throw Object.assign(new Error('NXDOMAIN'), { code: 'ENOTFOUND' }); return ['93.184.216.34']; };

export const realFetch = globalThis.fetch;
export const calls = [];
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const HTML = (s) => new Response(s, { status: 200, headers: { 'content-type': 'text/html' } });
globalThis.fetch = async (input, init = {}) => {
  const url = String(input?.url || input);
  if (url.startsWith('http://127.0.0.1')) return realFetch(input, init);
  calls.push(url);
  if (url.includes('api.amazon.com/auth/o2/token')) return J({ access_token: 'atok', expires_in: 3600 });
  if (url.includes('creatorsapi.amazon/catalog/v1/searchItems')) return J({ searchResult: { items: [
    { asin: 'B0TEST0001', detailPageURL: 'https://www.amazon.com/dp/B0TEST0001?tag=tag-20', images: { primary: { large: { url: 'https://m.media-amazon.com/x.jpg' } } }, itemInfo: { title: { displayValue: 'Sony WH-1000XM5 Wireless Headphones' }, byLineInfo: { brand: { displayValue: 'Sony' } } },
      offersV2: { listings: [{ isBuyBoxWinner: true, price: { money: { amount: 328, currency: 'USD' }, savingBasis: { money: { amount: 399.99, currency: 'USD' } } }, availability: { type: 'IN_STOCK' }, merchantInfo: { name: 'Amazon.com' } }] }, customerReviews: { count: 5000, starRating: { value: 4.6 } } }] } });
  if (url.includes('creatorsapi.amazon/catalog/v1/getItems')) return J({ itemsResult: { items: [{ asin: 'B0TEST0001', detailPageURL: 'https://www.amazon.com/dp/B0TEST0001', itemInfo: { title: { displayValue: 'Sony WH-1000XM5 Wireless Headphones' } }, offersV2: { listings: [{ price: { money: { amount: 328, currency: 'USD' } }, availability: { type: 'IN_STOCK' } }] } }] } });
  if (url.includes('api.ebay.com/identity')) return J({ access_token: 'etok', expires_in: 7200 });
  if (url.includes('item_summary/search')) return J({ itemSummaries: [{ itemId: 'v1|123|0', legacyItemId: '123456789012', title: 'Sony WH-1000XM5 Noise Cancelling Headphones Black', price: { value: '299.99', currency: 'USD' }, image: { imageUrl: 'https://i.ebayimg.com/a.jpg' }, itemWebUrl: 'https://www.ebay.com/itm/123456789012', seller: { username: 'topseller', feedbackPercentage: '99.8' }, condition: 'New', shippingOptions: [{ shippingCost: { value: '0.00', currency: 'USD' } }] }] });
  if (url.includes('get_item_by_legacy_id')) return J({ itemId: 'v1|123|0', title: 'Sony WH-1000XM5 Noise Cancelling Headphones Black', price: { value: '299.99', currency: 'USD' }, image: { imageUrl: 'https://i.ebayimg.com/a.jpg' }, itemWebUrl: 'https://www.ebay.com/itm/123456789012', condition: 'New' });
  if (url.includes('openapi.etsy.com/v3/application/listings/active')) return J({ results: [{ listing_id: 777, title: 'Handmade leather headphone stand', price: { amount: 2599, divisor: 100, currency_code: 'USD' }, url: 'https://www.etsy.com/listing/777/handmade', images: [{ url_570xN: 'https://i.etsystatic.com/p.jpg' }], quantity: 10, state: 'active', num_favorers: 50 }] });
  if (url.includes('openapi.etsy.com/v3/application/listings/777')) return J({ listing_id: 777, title: 'Handmade leather headphone stand', price: { amount: 2599, divisor: 100, currency_code: 'USD' }, url: 'https://www.etsy.com/listing/777/handmade', images: [{ url_570xN: 'https://i.etsystatic.com/p.jpg' }], quantity: 10, state: 'active' });
  if (url.includes('demo-store.com/meta.json')) return J({ currency: 'EUR' });
  if (url.includes('demo-store.com/search/suggest.json')) return J({ resources: { results: { products: [{ title: 'Sony WH-1000XM5 Headphones Cover', price: '19.00', compare_at_price_max: '25.00', available: true, image: '//cdn.shopify.com/c.jpg', url: '/products/cover?_pos=1', vendor: 'Demo' }] } } });
  if (url.includes('demo-store.com/products/') && url.endsWith('.js')) return J({ id: 1, handle: 'cool-shirt', title: 'Cool Shirt', vendor: 'Demo', price: 2500, compare_at_price: 3500, featured_image: '//cdn.shopify.com/s.jpg', available: true, variants: [{ price: 2500, available: true }] });
  if (url.includes('shop.example.com/item')) return HTML(`<html><head><title>x</title><meta property="og:image" content="https://shop.example.com/i.jpg">
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Acme Widget &amp; Co","brand":{"name":"Acme"},"image":["https://shop.example.com/i.jpg"],"aggregateRating":{"ratingValue":"4.4","reviewCount":"120"},"offers":{"@type":"Offer","price":"1,299.50","priceCurrency":"EUR","availability":"https://schema.org/InStock"}}</script></head><body></body></html>`);
  if (url.includes('captcha.example.com')) return HTML('<html><title>Robot Check</title>Enter the characters you see captcha</html>');
  if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nAllow: /', { status: 200, headers: { 'content-type': 'text/plain' } });
  if (url.includes('www.amazon.com/s?k=')) return HTML(`<div data-component-type="s-search-result" data-asin="B0SCRAPE01">
    <a href="/dp/B0SCRAPE01"><img class="s-image" src="https://m.media-amazon.com/scrape.jpg"></a>
    <h2><span>Sony WH-1000XM5 Wireless Headphones</span></h2>
    <span class="a-offscreen">$328.00</span><span class="a-icon-alt">4.6 out of 5 stars</span><span>5,000 ratings</span><span>Sold by Sony Store</span>
  </div>`);
  if (url.includes('www.ebay.com/sch/i.html')) return HTML(`<ul><li class="s-item"><div class="s-item__title">Sony WH-1000XM5 Noise Cancelling Headphones</div>
    <a class="s-item__link" href="https://www.ebay.com/itm/987654321098"><img class="s-item__image-img" src="https://i.ebayimg.com/scrape.jpg"></a>
    <span class="s-item__price">$299.99</span><span class="s-item__seller-info-text">topseller</span><span class="SECONDARY_INFO">New</span></li></ul>`);
  if (url.includes('www.etsy.com/search?q=')) return HTML(`<script type="application/ld+json">{"@type":"ItemList","itemListElement":[{"@type":"Product","name":"Handmade leather headphone stand","brand":{"name":"Demo"},"image":["https://i.etsystatic.com/scrape.jpg"],"aggregateRating":{"ratingValue":"4.8","reviewCount":"21"},"offers":{"@type":"Offer","price":"25.99","priceCurrency":"USD","seller":{"name":"DemoShop"}},"url":"https://www.etsy.com/listing/888/handmade"}]}</script>`);
  if (url.includes('api.anthropic.com')) return J({ content: [{ type: 'text', text: JSON.stringify({ name: 'Sony WH-1000XM5', brand: 'Sony', category: 'audio', query: 'Sony WH-1000XM5', confidence: 0.93 }) }] });
  if (url.includes('generativelanguage.googleapis.com')) { const body = String(init.body || ''); return J({ candidates: [{ content: { parts: [{ text: body.includes('inline_data') ? JSON.stringify({ name: 'Sony WH-1000XM5', brand: 'Sony', category: 'audio', query: 'Sony WH-1000XM5', confidence: 0.9 }) : 'Gemini answer: hello from the free tier.' }] } }] }); }
  if (url.includes('api.duckduckgo.com')) return J(url.includes('zorblax') ? { Heading: 'Zorblax', AbstractText: 'A zorblax is a made-up test word. It is only used in tests. Third sentence here. Fourth one.', AbstractURL: 'https://duckduckgo.com/Zorblax' } : {});
  if (url.includes('wikipedia.org/w/api.php') && url.includes('zorblax')) return J(url.includes('list=search') ? { query: { search: [] } } : ['zorblax', [], [], []]);
  if (url.includes('wikipedia.org/w/api.php')) return J(['einstein', ['Albert Einstein'], [''], ['x']]);
  if (url.includes('wikipedia.org/api/rest_v1')) return J({ title: 'Albert Einstein', extract: 'Albert Einstein was a German-born theoretical physicist. He developed the theory of relativity. He won the Nobel Prize in 1921. Extra sentence.', content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Albert_Einstein' } } });
  return new Response('not mocked: ' + url, { status: 404 });
};

