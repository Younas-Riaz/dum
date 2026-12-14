// Backend test-suite:  npm test      (no network needed - external stores are mocked)
import { realFetch, calls } from './mocks.mjs';

const { createServer } = await import('../dev-server.js');
const { getDB } = await import('../lib/db.js');
const srv = createServer(); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${srv.address().port}/api`;

let pass = 0, fail = 0; const failures = [];
const ok = (cond, name, extra) => { if (cond) pass++; else { fail++; failures.push(name + (extra !== undefined ? ` -> ${typeof extra === 'string' ? extra : JSON.stringify(extra).slice(0, 300)}` : '')); } };

function client() {
  let cookie = '';
  const call = async (method, path, body, headers = {}) => {
    const r = await realFetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'SmartCompare', ...(cookie ? { cookie } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0].endsWith('=') ? '' : sc.split(';')[0];
    let data = null; try { data = await r.json(); } catch { /* empty */ }
    return { status: r.status, data };
  };
  return { get: (p) => call('GET', p), post: (p, b = {}) => call('POST', p, b), put: (p, b) => call('PUT', p, b), patch: (p, b) => call('PATCH', p, b), del: (p) => call('DELETE', p), call };
}

const anon = client(), user = client(), admin = client();

// ───────────── basics
let r = await anon.get('/health'); ok(r.status === 200 && r.data.ok, 'health', r);
r = await anon.get('/nope'); ok(r.status === 404, 'unknown route 404', r.status);
r = await anon.call('POST', '/auth/login', { email: 'a', password: 'b' }, { 'X-Requested-With': '' }); ok(r.status === 403, 'CSRF header required', r.status);
r = await anon.get('/health'); ok(r.data.db === 'memory' && r.data.persistent === false && r.data.schema >= 4, 'health reports the database', r.data);
r = await anon.get('/meta'); ok(r.data.categories.length === 6 && r.data.platforms.length === 4 && r.data.stats.products === 0, 'meta: fresh database has 6 categories and NO fake products', r.data.stats);
r = await anon.get('/home'); ok(r.data.trending.length === 0 && r.data.deals.length === 0, 'home: empty catalogue is handled');
r = await anon.get('/products'); ok(r.data.total === 0 && r.data.items.length === 0, 'catalogue starts empty');
r = await anon.post('/chat', { message: 'best phone under 100k', session: 'e1' }); ok(r.data.intent === 'recommend' && String(r.data.actions[0]?.href).startsWith('/compare?find='), 'chatbot with an empty catalogue offers live search', r.data);

// admin login + sample catalogue (the app itself ships with no sample data)
r = await admin.post('/auth/login', { email: 'admin@smartcompare.com', password: 'admin123' }); ok(r.status === 200 && r.data.user.role === 'admin', 'seeded admin login (admin123)', r.data);
r = await admin.get('/admin/stats'); ok(r.data.default_password === true, 'default admin password is flagged');
r = await admin.post('/admin/demo-products'); ok(r.data.added === 12, 'sample products can be loaded on request', r.data);
r = await admin.post('/admin/demo-products'); ok(r.data.added === 0, 'sample products load is idempotent');
r = await anon.get('/meta'); ok(r.data.stats.products === 12, 'meta after loading samples');
r = await anon.get('/home'); ok(r.data.trending.length === 8 && r.data.deals.length === 4, 'home');

// ───────────── catalogue
r = await anon.get('/products'); ok(r.data.total === 12 && r.data.items.length === 12 && r.data.brands.includes('Apple'), 'products list');
r = await anon.get('/products?q=iphne'); ok(r.data.items[0]?.name.includes('iPhone'), 'fuzzy search typo "iphne"', r.data.items.map((x) => x.name));
r = await anon.get('/products?q=samsung&category=wearables'); ok(r.data.total === 1 && r.data.items[0].name.includes('Watch'), 'search + category');
r = await anon.get('/products?sort=price_asc&per=3&page=2'); ok(r.data.items.length === 3 && r.data.pages === 4, 'pagination/sort', r.data);
r = await anon.get('/products?min=200000&max=300000'); ok(r.data.items.every((x) => x.lowest_pkr >= 200000 && x.lowest_pkr <= 300000) && r.data.total >= 3, 'price filter');
r = await anon.get('/suggest?q=son'); ok(r.data.items.some((x) => x.name.includes('Sony')), 'suggest');
r = await anon.get('/products/1'); ok(r.status === 200 && r.data.product.offers.length === 4 && r.data.product.specs.length === 8 && r.data.history.length >= 5 && r.data.related.length === 2, 'product detail', r.data.product?.offers?.length);
ok(r.data.product.offers[0].is_best_price && r.data.product.offers[0].score.score > 50, 'best price offer scored');
for (let id = 1; id <= 12; id++) { const d = await anon.get('/products/' + id); ok(d.data.product?.specs?.length >= 8 && d.data.product.offers.length >= 2, `product ${id} has specs+offers`); }
r = await anon.get('/products/9999'); ok(r.status === 404, 'missing product 404');

// ───────────── auth
r = await anon.post('/auth/signup', { name: 'T', email: 'bad', password: '1' }); ok(r.status === 400, 'signup validation');
{
  const bad = async (email, re, name) => { const x = await anon.post('/auth/signup', { name: 'Mail Test', email, password: 'secret12' }); ok(x.status === 400 && re.test(x.data.error), `email rejected: ${name}`, x.data); return x; };
  await bad('plainaddress', /@/, 'no @'); await bad('a b@gmail.com', /spaces/, 'space'); await bad('john@gmail', /dot/, 'no dot in domain'); await bad('.john@gmail.com', /dot/i, 'leading dot');
  await bad('jo..hn@gmail.com', /two dots/, 'double dot'); await bad('abc@gmail.com', /6 to 30/, 'gmail username too short'); await bad('john.smith@gmail.com.', /domain/i, 'trailing dot');
  await bad('john@gmail.c', /ending/, 'one-letter ending'); await bad('someone@mailinator.com', /Temporary/, 'disposable address'); await bad('someone@nonexistentdomain-xyz.com', /cannot receive email/, 'domain without mail server (DNS check)');
  const t1 = await bad('john.smith@gmial.com', /Did you mean john\.smith@gmail\.com/, 'gmail typo'); ok(t1.data.suggestion === 'john.smith@gmail.com' && t1.data.field === 'email', 'typo suggestion is returned');
  await bad('ali@yaho.com', /yahoo\.com/, 'yahoo typo'); await bad('sara@hotmial.com', /hotmail\.com/, 'hotmail typo'); await bad('x.y.z.ali@gmail.co', /gmail\.com/, 'gmail.co typo');
  let x = await anon.post('/auth/signup', { name: 'Pw Test', email: 'pw.test1@gmail.com', password: 'password123' }); ok(x.status === 400 && /common/.test(x.data.error), 'weak password rejected');
  x = await anon.post('/auth/signup', { name: 'Pw Test', email: 'pw.test1@gmail.com', password: 'abcdefgh' }); ok(x.status === 400 && /letter and one number/.test(x.data.error), 'password needs a number');
  x = await anon.post('/auth/signup', { name: 'Pw Test', email: 'pw.test1@gmail.com', password: 'abc123' }); ok(x.status === 400 && /8 characters/.test(x.data.error), 'password minimum 8');
  const gm = client(); x = await gm.post('/auth/signup', { name: 'Gmail Person', email: 'John.Doe+shop@Gmail.com', password: 'secret12' }); ok(x.status === 200 && x.data.user.email === 'john.doe+shop@gmail.com', 'valid Gmail accepted (lower-cased)', x.data);
  x = await anon.post('/auth/signup', { name: 'Dup', email: 'j.o.h.n.d.o.e@gmail.com', password: 'secret12' }); ok(x.status === 409, 'Gmail dots / +tag cannot create a duplicate account', x.data);
  const lc = client(); x = await lc.post('/auth/login', { email: 'johndoe@gmail.com', password: 'secret12' }); ok(x.status === 200, 'login works with the dot-less Gmail form', x.data);
  x = await lc.post('/auth/login', { email: 'not-an-email', password: 'secret12' }); ok(x.status === 400 && /@/.test(x.data.error), 'login rejects a wrong email format');
  x = await lc.post('/auth/login', { email: 'john@gmial.com', password: 'x' }); ok(x.status === 400 && x.data.suggestion === 'john@gmail.com', 'login suggests the right Gmail domain');
}
r = await user.post('/auth/signup', { name: 'Test User', email: 'Test@Example.com', password: 'secret12' }); ok(r.status === 200 && r.data.user.email === 'test@example.com', 'signup', r.data);
r = await user.get('/auth/me'); ok(r.data.user?.name === 'Test User' && r.data.unread === 1, 'me after signup', r.data);
r = await anon.post('/auth/signup', { name: 'Dup', email: 'test@example.com', password: 'secret12' }); ok(r.status === 409, 'duplicate email');
r = await user.post('/auth/logout'); r = await user.get('/auth/me'); ok(r.data.user === null, 'logout');
r = await user.post('/auth/login', { email: 'test@example.com', password: 'wrong' }); ok(r.status === 401, 'wrong password');
r = await user.post('/auth/login', { email: 'test@example.com', password: 'secret12' }); ok(r.status === 200, 'login');
r = await user.put('/auth/profile', { name: 'Renamed' }); ok(r.data.user.name === 'Renamed', 'profile update');
r = await user.post('/auth/password', { current: 'nope', next: 'newpass1' }); ok(r.status === 400, 'password: wrong current');
r = await user.post('/auth/password', { current: 'secret12', next: 'newpass1' }); ok(r.status === 200, 'password change');
r = await user.post('/auth/login', { email: 'test@example.com', password: 'newpass1' }); ok(r.status === 200, 'login with new password');
r = await anon.get('/favorites'); ok(r.status === 401, 'favorites needs login');
r = await user.get('/admin/stats'); ok(r.status === 403, 'admin route blocked for user');

// ───────────── user features
r = await user.post('/favorites', { product_id: 1 }); ok(r.data.favorite === true, 'favorite on');
r = await user.get('/favorites'); ok(r.data.items.length === 1, 'favorites list');
r = await user.post('/favorites', { product_id: 1 }); ok(r.data.favorite === false, 'favorite off');
r = await user.post('/tracking', { product_id: 1, target_price: 300000 }); ok(r.status === 200, 'track add', r);
r = await user.get('/tracking'); ok(r.data.items.length === 1 && r.data.items[0].reached === true, 'track reached', r.data);
r = await user.get('/notifications'); ok(r.data.items.some((n) => n.type === 'price_drop'), 'alert notification created');
r = await user.post('/tracking', { product_id: 2, target_price: 1 }); r = await user.post('/tracking', { product_id: 3, target_price: 1 }); r = await user.post('/tracking', { product_id: 4, target_price: 1 });
ok(r.status === 403, 'free plan tracking limit (3)', r);
const trk = (await user.get('/tracking')).data.items[0]; r = await user.del('/tracking/' + trk.id); ok(r.status === 200, 'track delete');
r = await user.post('/notifications/read-all'); r = await user.get('/notifications'); ok(r.data.unread === 0, 'read all');
const nid = r.data.items[0].id; r = await user.del('/notifications/' + nid); ok(r.status === 200, 'delete notification');
r = await user.get('/products?q=macbook'); r = await user.get('/history'); ok(r.data.items[0].query === 'macbook', 'history logged');
const hid = r.data.items[0].id; r = await user.del('/history/' + hid); ok(r.status === 200, 'history delete one');
r = await user.del('/history'); r = await user.get('/history'); ok(r.data.items.length === 0, 'history clear');
r = await anon.post('/contact', { name: 'Zed', email: 'zed@x.com', subject: 'Hi', message: 'Hello there, nice site!' }); ok(r.status === 200, 'contact (public)');
r = await anon.post('/contact', { name: 'Zed', email: 'bad', message: 'short' }); ok(r.status === 400, 'contact validation');

// comparisons
r = await user.post('/comparisons', { name: 'A vs B', ids: [1, 2] }); ok(r.status === 200, 'save comparison');
r = await user.post('/comparisons', { name: 'C', ids: [3, 4] }); r = await user.post('/comparisons', { name: 'D', ids: [5, 6] }); ok(r.status === 403, 'free plan comparison limit (2)', r);
r = await user.get('/comparisons'); ok(r.data.items.length === 2 && r.data.items[0].products.length === 2, 'list comparisons');
r = await user.get('/comparisons/' + r.data.items[0].id); ok(r.data.ids.length === 2, 'get comparison');
r = await user.del('/comparisons/' + r.data.id); ok(r.status === 200, 'delete comparison');

// payments (sandbox)
r = await user.post('/subscribe', { plan: 'basic', card: { number: '4242 4242 4242 4241', name: 'T', exp: '12/40', cvc: '123' } }); ok(r.status === 400, 'bad luhn rejected');
r = await user.post('/subscribe', { plan: 'basic', card: { number: '4000 0000 0000 0002', name: 'Test User', exp: '12/40', cvc: '123' } }); ok(r.status === 402, 'declined card', r);
r = await user.post('/subscribe', { plan: 'basic', card: { number: '4242 4242 4242 4242', name: 'Test User', exp: '01/20', cvc: '123' } }); ok(r.status === 400, 'expired card');
r = await user.post('/subscribe', { plan: 'basic', card: { number: '4242 4242 4242 4242', name: 'Test User', exp: '12/40', cvc: '123' } }); ok(r.status === 200 && r.data.user.plan === 'basic' && r.data.payment.status === 'completed' && !JSON.stringify(r.data).includes('4242424242424242'), 'subscribe basic', r.data);
r = await user.get('/payments'); ok(r.data.items.length === 2, 'payments list (failed + completed)');
r = await user.post('/tracking', { product_id: 4, target_price: 1 }); ok(r.status === 200, 'basic plan allows more alerts');

// ───────────── compare + live
r = await anon.post('/compare/resolve', { ids: [1, 2, 99] }); ok(r.data.items.length === 2 && r.data.verdict.best_value && r.data.spec_keys.includes('Display'), 'compare resolve', r.data);
const liveItem = { name: 'Gadget', offers: [{ platform: 'Amazon', price: 100, currency: 'USD', url: 'https://amazon.com/dp/B000000000', rating: 4.5 }], url: 'https://amazon.com/dp/B000000000' };
r = await anon.post('/compare/resolve', { ids: [1], live: [liveItem, { name: '<script>', offers: [] }] }); ok(r.data.items.length === 2 && r.data.items[1].kind === 'live' && r.data.items[1].offers[0].price_pkr === 28000, 'compare resolve with live item', r.data.items?.[1]);

r = await anon.get('/live/status'); ok(r.data.platforms.every((p) => p.configured), 'live status (keys present in test)', r.data);
r = await anon.get('/live/search?q=Sony%20WH-1000XM5'); 
const plats = new Set((r.data.groups || []).flatMap((g) => g.offers.map((o) => o.platform)));
ok(['Amazon', 'eBay'].every((p) => plats.has(p)) && !plats.has('Etsy'), 'live search returns relevant Amazon+eBay offers and filters unrelated Etsy listings', [...plats]);
ok(r.data.groups.some((g) => g.offers.length >= 2), 'same product grouped across stores', r.data.groups.map((g) => g.name + ':' + g.offers.length));
ok(r.data.catalog.some((c) => c.name.includes('Sony')), 'live search also matches catalogue');
const amz = r.data.groups.flatMap((g) => g.offers).find((o) => o.platform === 'Amazon'); ok(amz.price === 328 && amz.currency === 'USD' && amz.price_pkr === 91840 && amz.discount_pct === 18 && amz.rating === 4.6, 'amazon creators mapping', amz);
ok(r.data.notes.shopify?.ok === false && /matched the searched product/i.test(r.data.notes.shopify.error || ''), 'shopify unrelated listing is reported as no close match', r.data.notes.shopify);
r = await anon.get('/live/search?q=x'); ok(r.status === 400, 'live search too short');

r = await anon.post('/live/link', { urls: ['https://www.amazon.com/Sony-WH-1000XM5/dp/B0TEST0001/ref=sr_1_1'] });
ok(r.data.items[0].ok && r.data.items[0].comparable.offers.length >= 2 && r.data.items[0].catalog_match?.name.includes('Sony'), 'amazon link -> cross-store + catalogue match', r.data.items?.[0]?.comparable?.offers?.map((o) => o.platform));
r = await anon.post('/live/link', { urls: ['https://www.ebay.com/itm/Sony-Headphones/123456789012?hash=abc'] }); ok(r.data.items[0].ok && r.data.items[0].platform === 'ebay' && r.data.items[0].comparable.offers[0].price === 299.99, 'ebay link', r.data.items?.[0]);
r = await anon.post('/live/link', { urls: ['https://www.etsy.com/listing/777/handmade-leather'] }); ok(r.data.items[0].comparable.offers[0].price === 25.99, 'etsy link', r.data.items?.[0]?.comparable?.offers?.[0]);
r = await anon.post('/live/link', { urls: ['https://demo-store.com/products/cool-shirt'] }); ok(r.data.items[0].comparable.offers[0].price === 25 && r.data.items[0].comparable.offers[0].currency === 'EUR' && r.data.items[0].comparable.offers[0].original_price === 35, 'shopify link (no key)', r.data.items?.[0]?.comparable?.offers?.[0]);
r = await anon.post('/live/link', { urls: ['https://shop.example.com/item/42'] }); const g = r.data.items[0].comparable; ok(g.name === 'Acme Widget & Co' && g.offers[0].price === 1299.5 && g.offers[0].currency === 'EUR' && g.rating === 4.4, 'generic JSON-LD page', g);
r = await anon.post('/live/link', { urls: ['https://captcha.example.com/p/cool-gadget-pro'] }); ok(r.data.items[0].ok && r.data.items[0].partial === true && /cool gadget pro/i.test(r.data.items[0].comparable.name), 'blocked page -> partial offer from URL slug', r.data.items?.[0]);
r = await anon.post('/live/link', { urls: ['http://127.0.0.1/admin'] }); ok(r.data.items[0].ok === false || r.data.items[0].partial, 'SSRF: private address refused', r.data.items?.[0]);
r = await anon.post('/live/link', { urls: [] }); ok(r.status === 400, 'link: empty rejected');
r = await anon.post('/live/link', { urls: ['https://www.amazon.com/dp/B0TEST0001', 'https://www.ebay.com/itm/123456789012'] }); ok(r.data.items.length === 2 && r.data.items.every((i) => i.ok), 'two links compared');

const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
r = await anon.post('/live/image', { image: 'data:text/plain;base64,AAAA' }); ok(r.status === 400, 'image: bad type rejected');
process.env.ANTHROPIC_API_KEY = 'k';
r = await anon.post('/live/image', { image: pixel, filename: 'IMG_1234.png' }); ok(r.data.identified?.name === 'Sony WH-1000XM5' && r.data.groups.length >= 1, 'image -> AI identifies -> live search', r.data);
delete process.env.ANTHROPIC_API_KEY;
r = await anon.post('/live/image', { image: pixel, filename: 'iphone-16-pro.jpg' }); ok(r.data.identified?.from === 'hint' && r.data.query === 'iphone 16 pro', 'image without AI key falls back to filename hint', r.data);
r = await anon.post('/live/image', { image: pixel, filename: 'IMG_20240101_1234.jpg' }); ok(r.data.identified === null && /AI key/.test(r.data.message), 'image without key/hint explains', r.data);

// ───────────── admin
r = await admin.get('/admin/stats'); ok(r.data.counts.users >= 3 && r.data.top_products.length === 5 && r.data.signups.length === 7, 'admin stats', r.data.counts);
r = await admin.get('/admin/users'); ok(r.data.items.length >= 3, 'admin users');
const tu = r.data.items.find((u) => u.email === 'test@example.com');
r = await admin.patch('/admin/users/' + tu.id, { is_active: false }); ok(r.data.user.is_active === false, 'disable user');
r = await user.get('/auth/me'); ok(r.data.user === null, 'disabled user is logged out');
r = await admin.patch('/admin/users/' + tu.id, { is_active: true, role: 'admin' }); ok(r.data.user.role === 'admin', 'promote user');
r = await admin.patch('/admin/users/1', { role: 'user' }); ok(r.status === 400, 'cannot demote self');
r = await admin.del('/admin/users/' + tu.id); ok(r.status === 200, 'delete user');
const newProd = { name: 'Test Phone X', brand: 'Acme', category_id: 1, image: 'https://example.com/p.jpg', description: 'A test phone', rating: 4.2, review_count: 10, badge: 'New', badge_color: '#f59e0b', specs: 'Display: 6"\nRAM: 8 GB', sources: [{ platform: 'Daraz', price: 50000, original_price: 60000, shipping: 'Free', delivery_days: '2 days', seller: 'Daraz', rating: 4.5 }, { platform: 'Telemart', price: 52000 }] };
r = await admin.post('/admin/products', { ...newProd, name: '' }); ok(r.status === 400, 'product validation');
r = await admin.post('/admin/products', newProd); ok(r.status === 200 && r.data.product.id === 13 && r.data.product.specs.length === 2, 'admin create product', r.data);
r = await anon.get('/products/13'); ok(r.data.product.offers[0].price === 50000 && r.data.product.offers[0].discount_pct === 17, 'new product visible');
r = await admin.put('/admin/products/13', { ...newProd, sources: [{ ...newProd.sources[0], price: 48000 }, newProd.sources[1]] }); ok(r.data.product.sources[0].history.length === 2, 'price change appends history', r.data.product?.sources?.[0]);
r = await admin.post('/admin/products/13/toggle'); ok(r.data.is_active === false, 'deactivate'); r = await anon.get('/products/13'); ok(r.status === 404, 'inactive hidden from public');
r = await admin.post('/admin/products/13/toggle'); ok(r.data.is_active === true, 'restore');
r = await admin.del('/admin/products/13'); ok(r.status === 200, 'delete product');
r = await admin.post('/admin/categories', { name: 'Cameras', icon: '📷', description: 'DSLR' }); ok(r.status === 200 && r.data.category.slug === 'cameras', 'create category');
const catId = r.data.category.id;
r = await admin.post('/admin/categories', { id: catId, name: 'Cameras & Lenses', icon: '📷' }); ok(r.data.category.name === 'Cameras & Lenses', 'edit category');
r = await admin.post(`/admin/categories/${catId}/toggle`); ok(r.data.is_active === false, 'toggle category');
r = await admin.del('/admin/categories/1'); ok(r.status === 409, 'cannot delete category with products');
r = await admin.del('/admin/categories/' + catId); ok(r.status === 200, 'delete empty category');
r = await admin.get('/admin/messages'); ok(r.data.items.length >= 1, 'admin messages');
const mid = r.data.items[0].id; r = await admin.patch('/admin/messages/' + mid, { status: 'replied' }); ok(r.data.message.status === 'replied', 'message status');
r = await admin.del('/admin/messages/' + mid); ok(r.status === 200, 'message delete');
r = await admin.get('/admin/payments'); ok(r.data.items.length >= 2 && r.data.total > 0, 'admin payments');
const pay = r.data.items.find((p) => p.status === 'completed'); r = await admin.post(`/admin/payments/${pay.id}/refund`); ok(r.status === 200, 'refund');

// ───────────── admin: API keys (encrypted), database status, backup, AI from the admin panel
const regular = client(); await regular.post('/auth/signup', { name: 'Regular User', email: 'regular.user@gmail.com', password: 'secret12' });
r = await regular.get('/admin/settings'); ok(r.status === 403, 'API keys page is admin-only');
r = await admin.get('/admin/settings'); ok(r.data.items.length >= 20 && r.data.groups.length === 6, 'settings list');
const setting = (d, n) => d.items.find((i) => i.name === n);
ok(setting(r.data, 'EBAY_CLIENT_ID').source === 'env' && setting(r.data, 'EBAY_CLIENT_ID').value === '' && setting(r.data, 'EBAY_CLIENT_ID').masked === '••••••••', 'env keys are shown masked only (short keys fully hidden)');
ok(!JSON.stringify(r.data).includes('esec') && !JSON.stringify(r.data).includes('ekey'), 'secret values are never returned');
r = await admin.post('/admin/settings', { values: { EBAY_CLIENT_ID: 'saved-in-admin-9999', SHOPIFY_STORES: 'demo-store.com' } }); ok(r.data.changed === 2 && setting(r.data, 'EBAY_CLIENT_ID').source === 'admin' && setting(r.data, 'EBAY_CLIENT_ID').masked === '••••9999', 'API key saved from the admin panel', r.data.changed);
{ const rows = await (await getDB()).settingsAll(); const e = rows.find((x) => x.name === 'EBAY_CLIENT_ID').value;
  ok(e.startsWith('enc1:') && !e.includes('saved-in-admin'), 'API keys are stored encrypted in the database'); ok(rows.find((x) => x.name === 'SHOPIFY_STORES').value === 'demo-store.com', 'plain options are stored as text'); }
r = await admin.post('/admin/settings/test', { target: 'ebay' }); ok(r.data.ok === true && /eBay/.test(r.data.message), 'test connection: eBay', r.data);
r = await admin.post('/admin/settings/test', { target: 'shopify' }); ok(r.data.ok === true, 'test connection: Shopify', r.data);
r = await admin.post('/admin/settings/test', { target: 'ai' }); ok(r.data.ok === false && /No AI key/.test(r.data.message), 'test connection: AI without key says so', r.data);
r = await admin.post('/admin/settings', { values: { AI_PROVIDER: 'nonsense', NOT_A_SETTING: 'x' } }); ok(r.data.changed === 0, 'invalid option / unknown key ignored');
r = await admin.post('/admin/settings', { values: { EBAY_CLIENT_ID: '__delete__' } }); ok(setting(r.data, 'EBAY_CLIENT_ID').source === 'env', 'removing the saved key falls back to the environment');
r = await admin.post('/admin/settings', { values: { GEMINI_API_KEY: 'gem-key-1234' } }); ok(r.data.ai.active === 'gemini' && r.data.ai.vision === true, 'Gemini key detected for chat + photo');
r = await admin.post('/admin/settings/test', { target: 'ai' }); ok(r.data.ok === true && /gemini/.test(r.data.message), 'test connection: Gemini', r.data);
r = await anon.post('/chat', { message: 'asdkjh qwe zzz', session: 'ai1' }); ok(r.data.source === 'llm' && /Gemini answer/.test(r.data.reply), 'chatbot answers ANY question through the saved AI key', r.data);
r = await anon.post('/live/image', { image: pixel, filename: 'x.png' }); ok(r.data.identified?.name === 'Sony WH-1000XM5', 'photo recognition through Gemini', r.data.identified);
r = await admin.post('/admin/settings', { values: { GEMINI_API_KEY: null } }); ok(r.data.ai.active === null, 'AI key removed again');
r = await regular.get('/admin/system'); ok(r.status === 403, 'system page is admin-only');
r = await admin.get('/admin/system'); ok(r.data.database.tables.length === 23 && r.data.database.persistent === false && r.data.database.total_rows > 0 && r.data.checks.find((c) => c.id === 'database').ok === false && r.data.checks.find((c) => c.id === 'admin_password').ok === false, 'system status (tables, checks)', r.data.checks);
r = await admin.get('/admin/export'); ok(r.status === 200 && r.data.tables.products.length >= 12 && r.data.tables.users.every((u) => !('password' in u)) && !('settings' in r.data.tables), 'backup export hides passwords and keys');

// ───────────── chatbot / NLP
const bot = client();
const ask = async (message, ctx, extra = {}) => (await bot.post('/chat', { message, session: 's1', ctx, ...extra })).data;
const intents = [
  ['hi', 'greeting'], ['Assalam o alaikum', 'greeting'], ['salam bhai', 'greeting'], ['who are you?', 'identity'], ['tum kon ho', 'identity'], ['what can you do', 'capabilities'], ['thanks a lot', 'thanks'], ['shukriya', 'thanks'],
  ['how are you', 'how_are_you'], ['khuda hafiz', 'goodbye'], ['tell me a joke', 'joke'], ['koi joke sunao', 'joke'],
  ['how to compare using a link', 'link_how'], ['photo se compare kaise karen', 'photo_how'], ['do you support amazon and etsy', 'platforms'], ['how to enable dark mode', 'theme_how'],
  ['how do i set a price alert', 'alert_how'], ['plan kitne ka hai', 'plan_info'], ['how can i contact support', 'contact_support'], ['sab se sasta kya hai', 'cheapest'], ['show me the best deals', 'deals'],
  ['2 + 2 * 5', 'math'], ['what is oled', 'glossary'], ['ram kya hota hai', 'glossary'], ['SSD vs HDD', 'diff'], ['what to look for when buying a laptop', 'guide'], ['laptop kharidte waqt kya dekhein', 'guide'], ['20% discount on 5000', 'discount'], ['5 km to miles', 'units'], ['100 f to c', 'units'], ['iphone 16 storage', 'specs'], ['what is zorblax?', 'wikipedia'], ['100 usd to pkr', 'currency'], ['what time is it', 'time'],
  ['iphone 16 price', 'price_query'], ['price of galaxy s25', 'price_query'], ['sony xm5 kitne ka hai', 'price_query'], ['iphne 16 ki qeemat', 'price_query'], ['specs of macbook air', 'specs'], ['where to buy nintendo switch', 'where_buy'],
  ['iphone 16 vs galaxy s25', 'compare_products'], ['compare macbook air with dell xps', 'compare_products'], ['sony aur anker headphones compare karo', 'compare_products'],
  ['best phone under 100k', 'recommend'], ['mujhe 50 hazar tak ka phone chahiye', 'recommend'], ['laptop for programming under 300000', 'recommend'], ['best headphones for music', 'recommend'], ['2 lakh se kam laptop', 'recommend'], ['gaming console', 'recommend'],
  ['who is albert einstein?', 'wikipedia'], ['asdkjh qwe zzz', 'unknown'],
];
for (const [msg, want] of intents) { const d = await ask(msg); ok(d.intent === want, `NLP "${msg}" -> ${want}`, `${d.intent} (${d.reply?.slice(0, 80)})`); }
let d = await ask('best phone under 100k'); ok(d.cards.length > 0 && d.cards.every((c) => c.lowest_pkr <= 102000 && c.category_slug === 'smartphones'), 'budget filter respected', d.cards.map((c) => c.name + c.lowest_pkr));
d = await ask('mujhe 50 hazar tak ka phone chahiye'); ok(d.lang === 'ur' && /nahi mila/.test(d.reply) && d.cards.length === 3 && d.cards[0].lowest_pkr <= d.cards[1].lowest_pkr, 'nothing under budget -> nearest cheapest options (Roman Urdu)', d.reply);
d = await ask('phone under 95000'); ok(d.cards.length === 1 && d.cards[0].name.includes('Redmi'), 'budget 95000 -> only phones in range', d.cards.map((c) => c.name));
d = await ask('iphone 16 vs galaxy s25'); ok(d.cards.length === 2 && d.actions[0].href === '/compare?ids=1,2', 'compare actions/cards', d.actions);
d = await ask('iphone 16 price'); const ctx1 = d.ctx; ok(ctx1.products[0] === 1, 'context remembers product', ctx1);
d = await ask('uska spec batao', ctx1); ok(d.intent === 'specs' && d.reply.includes('A18'), 'follow-up "uska spec" uses context', d);
d = await ask('where can i buy it?', ctx1); ok(d.intent === 'where_buy' && /PriceOye/.test(d.reply), 'follow-up "it" uses context', d.reply);
d = await ask('best laptop under 400k'); const ctx2 = d.ctx; d = await ask('show cheaper', ctx2); ok(['recommend', 'cheapest'].includes(d.intent) && d.cards.length > 0 && d.cards.every((c) => c.category_slug === 'laptops'), 'follow-up "cheaper" keeps category', d.cards.map((c) => c.name));
d = await ask('20% discount on 5000'); ok(/4,000/.test(d.reply) && /1,000/.test(d.reply), 'discount calculator', d.reply);
d = await ask('5 km to miles'); ok(/3\.11/.test(d.reply), 'unit conversion km->miles', d.reply);
d = await ask('100 f to c'); ok(/37\.78/.test(d.reply), 'unit conversion F->C', d.reply);
d = await ask('what is oled'); ok(/pixel/i.test(d.reply) && d.source === 'knowledge', 'glossary answer (English)', d.reply);
d = await ask('OLED kya hota hai'); ok(/screen/i.test(d.reply) && d.lang === 'ur', 'glossary answer (Roman Urdu)', d.reply);
d = await ask('what is zorblax?'); ok(d.source === 'duckduckgo' && !d.reply.includes('Fourth'), 'free fallback: Wikipedia empty -> DuckDuckGo', d);
d = await ask('iphone 16 storage'); ok(d.intent === 'specs' && /128 GB/.test(d.reply), 'product spec question is not hijacked by the glossary', d.reply);
d = await ask('100 usd to pkr'); ok(/28,000/.test(d.reply), 'currency math', d.reply);
d = await ask('2 + 2 * 5'); ok(/12/.test(d.reply), 'math result', d.reply);
d = await ask('who is albert einstein?'); ok(/Einstein/.test(d.reply) && d.source === 'wikipedia' && !d.reply.includes('Extra sentence'), 'wikipedia fallback (3 sentences max)', d.reply);
process.env.ANTHROPIC_API_KEY = 'k'; globalThis.__orig = 1;
d = await ask('asdkjh qwe zzz'); ok(d.source === 'llm' || d.intent === 'llm', 'LLM fallback when key present', d.intent);
delete process.env.ANTHROPIC_API_KEY;
d = await ask('x'.repeat(3000)); ok(d.reply, 'long message handled');
r = await bot.post('/chat', { message: '   ' }); ok(r.status === 400, 'empty chat rejected');
r = await admin.get('/admin/chat-logs'); ok(r.data.sessions.length >= 1 && r.data.sessions[0].messages.length > 2, 'admin chat logs', r.data.total);
r = await admin.del('/admin/chat-logs'); r = await admin.get('/admin/chat-logs'); ok(r.data.total === 0, 'clear chat logs');

// ───────────── unit: parsers
const { parseProductHtml, toNumber } = await import('../lib/providers/generic.js');
ok(toNumber('1.299,50') === 1299.5 && toNumber('$1,299.50') === 1299.5 && toNumber('12,5') === 12.5 && toNumber('abc') === null, 'toNumber formats');
const { detect } = await import('../lib/providers/index.js');
ok(detect('https://www.amazon.co.uk/dp/B09B8V1LZ3').platform === 'amazon' && detect('https://www.amazon.com/gp/product/B09B8V1LZ3?x=1').id === 'B09B8V1LZ3', 'detect amazon');
ok(detect('https://www.ebay.co.uk/itm/Foo-Bar/123456789012').id === '123456789012' && detect('ebay.com/itm/123456789012').platform === 'ebay', 'detect ebay');
ok(detect('https://www.etsy.com/listing/123/slug').id === '123' && detect('https://x.myshopify.com/products/foo').platform === 'shopify' && detect('https://random.com/page').platform === 'web', 'detect etsy/shopify/web');
const ogOnly = parseProductHtml('<head><meta content="Nice Lamp" property="og:title"><meta property="product:price:amount" content="19.99"><meta property="product:price:currency" content="GBP"></head>');
ok(ogOnly.title === 'Nice Lamp' && ogOnly.price === 19.99 && ogOnly.currency === 'GBP', 'OpenGraph fallback (content before property)', ogOnly);

// ───────────── v5: live scrapers, smart matching, Albert RAG, analytics
{
  const { parseAmazon } = await import('../lib/scrapers/amazon.js');
  const { parseEbay } = await import('../lib/scrapers/ebay.js');
  const { parseEtsy } = await import('../lib/scrapers/etsy.js');
  const { mapSuggest } = await import('../lib/scrapers/shopify.js');

  const amazonHtml = `<div data-component-type="s-search-result" data-asin="B0TEST1234">
    <a href="/dp/B0TEST1234"><img class="s-image" src="https://m.media-amazon.com/a.jpg"></a>
    <h2><span>Sony WH-1000XM5 Wireless Headphones</span></h2>
    <span class="a-offscreen">$328.00</span>
    <span class="a-icon-alt">4.6 out of 5 stars</span><span>5,000 ratings</span><span>Sold by Sony Store</span>
  </div>`;
  const a = parseAmazon(amazonHtml, 'https://www.amazon.com/');
  ok(a.length === 1 && a[0].title.includes('WH-1000XM5') && a[0].price === 328 && a[0].currency === 'USD' && a[0].rating === 4.6 && a[0].review_count === 5000 && a[0].url.includes('B0TEST1234'), 'amazon public HTML parser', a[0]);

  const ebayHtml = `<ul><li class="s-item"><div class="s-item__title">Sony WH-1000XM5 Noise Cancelling Headphones</div>
    <a class="s-item__link" href="https://www.ebay.com/itm/123456789012"><img class="s-item__image-img" src="https://i.ebayimg.com/e.jpg"></a>
    <span class="s-item__price">$299.99</span><span class="s-item__seller-info-text">topseller</span><span class="SECONDARY_INFO">New</span></li></ul>`;
  const e = parseEbay(ebayHtml, 'https://www.ebay.com/');
  ok(e.length === 1 && e[0].title.includes('WH-1000XM5') && e[0].price === 299.99 && e[0].seller === 'topseller' && e[0].url.includes('/itm/123456789012'), 'ebay public HTML parser', e[0]);

  const etsyHtml = `<script type="application/ld+json">{"@type":"ItemList","itemListElement":[{"@type":"Product","name":"Handmade leather headphone stand","brand":{"name":"Demo"}, "image":["https://i.etsystatic.com/p.jpg"], "aggregateRating":{"ratingValue":"4.8","reviewCount":"21"}, "offers":{"@type":"Offer","price":"25.99","priceCurrency":"USD","seller":{"name":"DemoShop"}},"url":"https://www.etsy.com/listing/777/handmade"}]}</script>`;
  const et = parseEtsy(etsyHtml, 'https://www.etsy.com/');
  ok(et.length === 1 && et[0].title.includes('headphone stand') && et[0].price === 25.99 && et[0].review_count === 21, 'etsy JSON-LD parser', et[0]);

  const sh = mapSuggest('demo-store.com', { resources: { results: { products: [{ title: 'Sony WH-1000XM5 Headphones Cover', price: '19.00', available: true, image: '//cdn.shopify.com/c.jpg', url: '/products/cover', vendor: 'Demo' }] } } }, 'EUR', 'https://demo-store.com');
  ok(sh.length === 1 && sh[0].price === 19 && sh[0].currency === 'EUR' && sh[0].url.startsWith('https://demo-store.com/products/'), 'shopify suggest parser', sh[0]);
}

{
  const { sameItem, groupScraped, fingerprint, categorySlugOf, storageOf, ramOf } = await import('../lib/matching.js');
  const sonyA = { platform: 'Amazon', title: 'Sony WH-1000XM5 Wireless Headphones Black', price: 328, currency: 'USD' };
  const sonyB = { platform: 'eBay', title: 'Sony WH-1000XM5 Noise Cancelling Headphones', price: 299.99, currency: 'USD' };
  const cover = { platform: 'Etsy', title: 'Silicone Case Cover for Sony WH-1000XM5', price: 9.99, currency: 'USD' };
  const phone128 = { platform: 'Amazon', title: 'Apple iPhone 16 128GB', price: 799, currency: 'USD' };
  const phone256 = { platform: 'eBay', title: 'Apple iPhone 16 256GB', price: 899, currency: 'USD' };
  ok(sameItem(sonyA, sonyB), 'matching merges equivalent Sony headphones across stores', [sonyA, sonyB]);
  ok(!sameItem(sonyA, cover), 'matching does not merge an accessory with the product');
  ok(!sameItem(phone128, phone256), 'matching does not merge different storage variants');
  ok(fingerprint(sonyA) === fingerprint(sonyB), 'fingerprint is stable for the same model', [fingerprint(sonyA), fingerprint(sonyB)]);
  ok(storageOf('iPhone 16 Pro 256 GB') === '256gb' && ramOf('16GB RAM 512GB SSD laptop') === '16gb', 'storage/ram extraction');
  ok(categorySlugOf('Apple iPhone 16 Pro') === 'smartphones' && categorySlugOf('Sony WH-1000XM5 headphones') === 'audio' && categorySlugOf('MacBook Air laptop') === 'laptops', 'category inference from titles');
  const groups = groupScraped([sonyA, sonyB, cover]);
  ok(groups.length === 2 && groups.find((g) => g.offers.length === 2)?.offers.every((o) => /Sony/.test(o.title)), 'groupScraped groups equivalents and keeps the accessory separate', groups.map((g) => g.offers.length));
}

{
  const { bestKnowledge, albertAnswer } = await import('../lib/albert.js');
  const { ALBERT_KNOWLEDGE } = await import('../lib/seed.js');
  const hit = bestKnowledge('where do the prices come from', ALBERT_KNOWLEDGE);
  ok(hit && hit.row.key === 'where-do-prices-come-from', 'Albert knowledge retrieval matches the right row', hit?.row?.key);

  const ans = await albertAnswer({ message: 'where do the prices come from?', lang: 'en', store: null, knowledge: ALBERT_KNOWLEDGE });
  ok(ans && ans.intent === 'albert' && /source URL/i.test(ans.reply), 'Albert answers a knowledge question without inventing a price', ans);

  const ur = await albertAnswer({ message: 'RAM aur storage mein kya farq hai', lang: 'ur', store: null, knowledge: ALBERT_KNOWLEDGE });
  ok(ur && /working memory/i.test(ur.reply), 'Albert answers in Roman Urdu', ur?.reply);

  const fakeStore = { list: async (name) => ({
    history: [{ query: 'iphone 16', results: 3 }, { query: 'iphone 16', results: 2 }, { query: 'sony xm5', results: 4 }],
    comparisons: [{ items: [{ name: 'iPhone 16' }, { name: 'Galaxy S25' }] }, { items: [{ name: 'iPhone 16' }, { name: 'Galaxy S25' }] }],
    scraped: [{ name: 'Sony WH-1000XM5', price: 328, currency: 'USD', source: 'amazon', url: 'https://example.com/x' }],
    analytics: [{ type: 'live_search' }],
  }[name] || []) };
  const trend = await albertAnswer({ message: 'what are the most searched comparisons?', lang: 'en', store: fakeStore });
  ok(trend && trend.intent === 'albert_trends' && /SmartCompare usage trends/i.test(trend.reply) && /iphone 16/.test(trend.reply), 'Albert answers site trends from real DB rows', trend?.reply);

  const latest = await albertAnswer({ message: 'show me the latest scraped products', lang: 'en', store: fakeStore });
  ok(latest && latest.intent === 'albert_scraped' && /Sony WH-1000XM5/.test(latest.reply), 'Albert lists scraped products with real prices', latest?.reply);

  const unknown = await albertAnswer({ message: 'zorblax qwerty nonsense', lang: 'en', store: null, knowledge: ALBERT_KNOWLEDGE });
  ok(unknown === null, 'Albert returns null (honest fallback) when nothing matches');
}

{
  const { track } = await import('../lib/analytics.js');
  const db = await getDB();
  const before = (await db.list('analytics')).length;
  await track(db, 'test_event', 'unit', 'analytics writer', { ok: true }, { session_id: 't1' });
  const rows = await db.list('analytics');
  ok(rows.length === before + 1 && rows.some((x) => x.type === 'test_event' && x.meta?.ok === true), 'analytics.track writes a real row', rows.at(-1));

  r = await anon.get('/scrape/search?q=Sony%20WH-1000XM5&platforms=amazon,ebay,etsy');
  ok(r.status === 200 && r.data.scraped === true && r.data.total_offers >= 3 && r.data.groups.some((g) => g.offers.length >= 2), 'public scraper search returns real offers and groups equivalents', { offers: r.data.total_offers, groups: r.data.groups?.map((g) => g.offers.length) });
  const allLive = (r.data.groups || []).flatMap((g) => g.offers || []);
  ok(allLive.length >= 3 && allLive.every((o) => Number(o.price) > 0 && /^https?:\/\//i.test(o.url) && /^https?:\/\//i.test(o.source_url)), 'every scraped offer has a real price and absolute source URL', allLive.map((o) => ({ price: o.price, url: o.url, source_url: o.source_url })));
  const scrapedRows = await db.list('scraped');
  ok(scrapedRows.length >= 2 && scrapedRows.every((x) => x.source_url && x.fetched_at && x.url), 'scraped products persist with source URL + fetch time', scrapedRows.length);

  r = await admin.get('/admin/scrape-logs');
  ok(r.data.total >= 3 && r.data.stats.items >= 3 && r.data.sources.length >= 3, 'admin scrape logs record every source', r.data.stats);
  r = await admin.get('/admin/source-status');
  ok(r.data.items.length >= 3 && r.data.items.every((x) => x.source && 'ok' in x), 'source health rows exist', r.data.items.map((x) => x.source));
  r = await admin.get('/admin/logs?type=scraping');
  ok(r.data.items.length >= 1 && r.data.types.some((t) => t.id === 'scraping' && t.n >= 1), 'unified logs include scraping events', r.data.types);

  r = await admin.get('/admin/trends?days=7'); ok(r.status === 200 && r.data.series.length === 7 && Array.isArray(r.data.brands) && Array.isArray(r.data.weekly) && Array.isArray(r.data.most_compared) && Array.isArray(r.data.trending), 'admin trends returns brands, weekly, trending, most_compared', Object.keys(r.data));
  ok(r.data.totals.scraped >= 2 && r.data.sources.length >= 3, 'trends count persisted scraped products and sources', r.data.totals);
  r = await admin.get('/admin/logs?type=all'); ok(r.status === 200 && Array.isArray(r.data.types) && r.data.types.some((t) => t.id === 'scraping'), 'admin logs has unified types', r.data.types);
  r = await admin.get('/admin/activity?type=all'); ok(r.status === 200 && Array.isArray(r.data.items) && r.data.counts, 'admin activity returns counts and date range');
  r = await admin.get('/admin/most-searched?kind=all&days=0'); ok(r.status === 200 && Array.isArray(r.data.combos) && Array.isArray(r.data.top_stores) && Array.isArray(r.data.by_category), 'most-searched returns combos, stores and categories');
  r = await admin.get('/admin/categories'); ok(r.status === 200 && r.data.items.length === 6 && r.data.items.every((x) => typeof x.scraped === 'number'), 'admin categories includes scraped counts', r.data.items[0]);
  r = await anon.get('/meta'); ok(r.status === 200 && r.data.categories.every((x) => 'scraped_count' in x), 'meta categories expose dynamic scraped data');
}

srv.close();
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) { console.log('\nFAILURES:\n - ' + failures.join('\n - ')); process.exit(1); }
console.log('Network calls to external stores were all mocked:', calls.length);
process.exit(0);
