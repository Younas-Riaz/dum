// Optional SAMPLE catalogue (loaded only on request: admin -> Database -> 'Load sample products', or env SEED_DEMO=1)
const U = (id) => `https://images.unsplash.com/${id}?w=600&q=80`;
const iso = (d) => d.toISOString();
const daysAgo = (n) => new Date(Date.now() - n * 86400000);

export const STORE_LINKS = {
  'Daraz': (q) => `https://www.daraz.pk/catalog/?q=${q}`,
  'PriceOye': (q) => `https://priceoye.pk/search?q=${q}`,
  'Shophive': (q) => `https://www.shophive.com/catalogsearch/result/?q=${q}`,
  'Telemart': (q) => `https://www.telemart.pk/catalogsearch/result/?q=${q}`,
  'iShopping': (q) => `https://www.ishopping.pk/catalogsearch/result/?q=${q}`,
  'Mercantile': (q) => `https://www.mercantile.com.pk/?s=${q}`,
  'Samsung PK': (q) => `https://www.samsung.com/pk/search/?searchvalue=${q}`,
};
const ICON = { 'Daraz': '🛒', 'iShopping': '🍎', 'Mercantile': '🏬', 'PriceOye': '💰', 'Samsung PK': '📱', 'Shophive': '🛍️', 'Telemart': '🏪' };

// name, brand, cat, image, description, rating, reviews, badge, badgeColor, views, specs, sources
// source: [store, price, original, shipping, delivery, seller, rating]
const PRODUCTS = [
  ['Apple iPhone 16 128GB', 'Apple', 1, 'photo-1695048133142-1a20484d2569', 'The iPhone 16 features the powerful A18 chip, an upgraded 48MP camera system, Action Button, and Camera Control. Superfast 5G and all-day battery life.', 4.8, 15420, 'Top Rated', '#0a9168', 980,
    { Display: '6.1" Super Retina XDR OLED', Processor: 'Apple A18', RAM: '8 GB', Storage: '128 GB', Camera: '48MP + 12MP Ultra Wide', Battery: '3561 mAh', OS: 'iOS 18', Connectivity: '5G, Wi-Fi 6E, USB-C' },
    [['Daraz', 259999, 279999, 'Free', '1-3 days', 'Daraz Mall', 4.7], ['iShopping', 264999, 284999, 'Free', '2-4 days', 'iShopping Official', 4.8], ['Mercantile', 262000, 280000, 'Free', '2-3 days', 'Mercantile PK', 4.6], ['PriceOye', 257500, 278000, 'PKR 200', '3-5 days', 'PriceOye Store', 4.5]]],
  ['Samsung Galaxy S25 256GB', 'Samsung', 1, 'photo-1610945415295-d9bbf067e59c', 'Galaxy S25 brings Snapdragon 8 Elite, Galaxy AI, a 50MP ProVisual Engine camera, and titanium frame. One UI 7 with 7 years of OS updates.', 4.7, 11380, 'Best Seller', '#d97706', 870,
    { Display: '6.2" Dynamic AMOLED 2X', Processor: 'Snapdragon 8 Elite', RAM: '12 GB', Storage: '256 GB', Camera: '50MP + 12MP + 10MP', Battery: '4000 mAh', OS: 'Android 15 / One UI 7', Connectivity: '5G, Wi-Fi 7, USB-C' },
    [['Daraz', 219999, 239999, 'Free', '1-3 days', 'Samsung Official', 4.6], ['Samsung PK', 224999, 249999, 'Free', '2-4 days', 'Samsung Pakistan', 4.8], ['Shophive', 216500, 235000, 'PKR 200', '3-5 days', 'Shophive', 4.5], ['Telemart', 221000, 241000, 'Free', '2-3 days', 'Telemart', 4.4]]],
  ['Xiaomi Redmi Note 14 Pro 512GB', 'Xiaomi', 1, 'photo-1574944985070-8f3ebc6b79d2', '200MP camera, Dimensity 7300 Ultra, 5500mAh battery with 67W turbo charging. The best mid-range camera phone.', 4.5, 8760, 'Best Value', '#f59e0b', 640,
    { Display: '6.67" AMOLED 120Hz', Processor: 'Dimensity 7300 Ultra', RAM: '12 GB', Storage: '512 GB', Camera: '200MP Main', Battery: '5500 mAh 67W', OS: 'Android 14 / HyperOS', Connectivity: '4G, Wi-Fi 6' },
    [['Daraz', 92999, 102999, 'Free', '1-3 days', 'Xiaomi Official', 4.4], ['PriceOye', 89999, 99999, 'PKR 150', '3-5 days', 'PriceOye', 4.3], ['Telemart', 91500, 101500, 'Free', '2-4 days', 'Telemart', 4.5]]],
  ['Apple MacBook Air M3 13"', 'Apple', 2, 'photo-1541807084-5c52b6b3adef', 'MacBook Air with M3 chip - up to 18 hours battery, fanless design, 13.6" Liquid Retina display. The world\'s most popular laptop.', 4.9, 9840, 'Editors Pick', '#7c3aed', 760,
    { Display: '13.6" Liquid Retina', Processor: 'Apple M3', RAM: '8 GB Unified', Storage: '256 GB SSD', GPU: 'Apple M3 10-core', Battery: 'Up to 18 hours', OS: 'macOS Sonoma', Ports: '2x USB-C, MagSafe 3' },
    [['Daraz', 284999, 309999, 'Free', '2-4 days', 'Apple Authorized', 4.8], ['iShopping', 289999, 315000, 'Free', '2-3 days', 'iShopping', 4.9], ['Shophive', 282000, 305000, 'Free', '3-5 days', 'Shophive', 4.7]]],
  ['Dell XPS 15 Intel i7', 'Dell', 2, 'photo-1593642632559-0c6d3fc62b89', '15.6" OLED 3.5K display, Intel Core i7-13700H, NVIDIA RTX 4060 8GB, 512GB SSD. Premium laptop for creators and developers.', 4.6, 7210, null, '#0a9168', 410,
    { Display: '15.6" OLED 3.5K Touch', Processor: 'Intel Core i7-13700H', RAM: '16 GB DDR5', Storage: '512 GB NVMe SSD', GPU: 'NVIDIA RTX 4060 8GB', Battery: 'Up to 13 hours', OS: 'Windows 11 Home', Ports: 'Thunderbolt 4, USB-C, SD card' },
    [['Daraz', 379999, 419999, 'Free', '3-5 days', 'Dell Authorized', 4.5], ['Telemart', 384999, 424999, 'Free', '3-5 days', 'Telemart', 4.4], ['Shophive', 375000, 415000, 'PKR 300', '4-6 days', 'Shophive', 4.6]]],
  ['HP Pavilion 15 Core i5', 'HP', 2, 'photo-1496181133206-80ce9b88a853', 'Reliable everyday laptop with Intel Core i5, 16GB RAM, 512GB SSD and Full HD display. Perfect for students and professionals.', 4.3, 5430, null, '#0a9168', 380,
    { Display: '15.6" Full HD IPS', Processor: 'Intel Core i5-1335U', RAM: '16 GB DDR4', Storage: '512 GB SSD', GPU: 'Intel Iris Xe', Battery: 'Up to 9 hours', OS: 'Windows 11 Home', Ports: 'USB-C, 2x USB-A, HDMI' },
    [['Daraz', 169999, 189999, 'Free', '1-3 days', 'HP Authorized', 4.3], ['Telemart', 172999, 192999, 'Free', '2-4 days', 'Telemart', 4.2]]],
  ['Sony WH-1000XM5', 'Sony', 3, 'photo-1505740420928-5e560c06d30e', 'Industry-leading noise cancellation, 30-hour battery, 8 microphones with AI-powered noise reduction. The best headphones available.', 4.9, 21340, 'Best ANC', '#e11d48', 920,
    { Type: 'Over-Ear Wireless ANC', Driver: '30mm Carbon Fibre', Battery: '30 hours (ANC on)', Charging: 'USB-C, 3 min = 3 hrs', Codec: 'LDAC, AAC, SBC', Mic: '8-mic AI noise reduction', Weight: '250g', Foldable: 'Yes' },
    [['Daraz', 87500, 107500, 'Free', '1-3 days', 'Sony Official', 4.7], ['Shophive', 89999, 109999, 'Free', '2-4 days', 'Shophive', 4.8], ['PriceOye', 85000, 105000, 'PKR 200', '3-5 days', 'PriceOye', 4.6]]],
  ['Anker Soundcore Q45', 'Anker', 3, 'photo-1583394838336-acd977736f90', '50-hour battery, LDAC Hi-Res Audio, Multi-mode ANC. Premium sound quality at an affordable price.', 4.6, 9870, 'Best Budget', '#f59e0b', 560,
    { Type: 'Over-Ear Wireless ANC', Driver: '40mm Dynamic', Battery: '50 hours (ANC off)', Charging: 'USB-C fast charge', Codec: 'LDAC, AAC, SBC', Mic: 'Dual-mic noise reduction', Weight: '295g', Foldable: 'Yes' },
    [['Daraz', 36999, 43999, 'Free', '1-3 days', 'Anker Official', 4.6], ['PriceOye', 37999, 44999, 'PKR 150', '3-5 days', 'PriceOye', 4.5]]],
  ['Apple Watch Series 10 45mm', 'Apple', 4, 'photo-1434493789847-2f02dc6ca35d', 'Thinnest Apple Watch ever. Larger Always-On display, faster charging, sleep apnea detection and crash detection built in.', 4.7, 12430, 'New', '#14b8a6', 700,
    { Display: '45mm LTPO OLED Always-On', Chip: 'Apple S10', Battery: '18 hours', Charging: 'MagSafe fast charge', Sensors: 'ECG, Blood O2, Temp, Crash', GPS: 'Precision dual-frequency', Water: '50m WR', OS: 'watchOS 11' },
    [['Daraz', 116999, 132999, 'Free', '1-3 days', 'Apple Authorized', 4.6], ['iShopping', 119999, 134999, 'Free', '2-4 days', 'iShopping', 4.7], ['Mercantile', 118000, 133000, 'Free', '2-3 days', 'Mercantile', 4.5]]],
  ['Samsung Galaxy Watch 7', 'Samsung', 4, 'photo-1617043786394-f977fa12eddf', 'Advanced health tracking with BioActive Sensor, Galaxy AI features, 40-hour battery and Google Wear OS.', 4.5, 8640, null, '#0a9168', 350,
    { Display: '44mm Super AMOLED', Chip: 'Exynos W1000', Battery: '40 hours', Charging: 'Wireless fast charge', Sensors: 'ECG, BIA, Temp, Sleep', GPS: 'Dual-frequency', Water: '5ATM + IP68', OS: 'Wear OS 5' },
    [['Daraz', 74999, 89999, 'Free', '1-3 days', 'Samsung Official', 4.5], ['Samsung PK', 79999, 94999, 'Free', '2-4 days', 'Samsung Pakistan', 4.6]]],
  ['Apple iPad Air 5th Gen', 'Apple', 5, 'photo-1544244015-0df4b3ffc6b0', 'M1 chip, 10.9" Liquid Retina display, USB-C, 5G ready. The most versatile iPad for creativity and productivity.', 4.8, 11230, null, '#0a9168', 520,
    { Display: '10.9" Liquid Retina', Chip: 'Apple M1', RAM: '8 GB', Storage: '64 GB', Camera: '12MP Wide + 12MP Ultra Wide front', Battery: 'Up to 10 hours', OS: 'iPadOS 17', Connectivity: 'Wi-Fi 6, optional 5G, USB-C' },
    [['Daraz', 154999, 174999, 'Free', '2-4 days', 'Apple Authorized', 4.7], ['iShopping', 159999, 179999, 'Free', '2-3 days', 'iShopping', 4.8]]],
  ['Nintendo Switch OLED', 'Nintendo', 6, 'photo-1578303512597-81e6cc155b3e', '7" vibrant OLED screen, 64GB storage, wide adjustable stand and enhanced stereo speakers. Play anywhere, anytime.', 4.8, 18760, 'Fan Favourite', '#e11d48', 830,
    { Display: '7" OLED 720p', Processor: 'NVIDIA Custom Tegra', Storage: '64 GB (expandable)', Battery: '4.5 - 9 hours', Modes: 'TV, Tabletop, Handheld', Controllers: 'Joy-Con (detachable)', Audio: 'Enhanced stereo speakers', Dock: 'LAN port included' },
    [['Daraz', 79999, 94999, 'Free', '1-3 days', 'Nintendo Official', 4.7], ['Shophive', 81999, 96999, 'Free', '2-4 days', 'Shophive', 4.8], ['Telemart', 78999, 93999, 'PKR 100', '2-3 days', 'Telemart', 4.6]]],
];

// deterministic pseudo-random so the demo history is stable
const rng = (seed) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

function history(price, original, seed) {
  const r = rng(seed); const pts = []; const start = Math.max(original || price, price);
  for (let i = 6; i >= 0; i--) {
    const t = i / 6;                                  // 1 -> oldest
    const p = i === 0 ? price : Math.round((price + (start - price) * t * (0.8 + r() * 0.5)) / 100) * 100;
    pts.push({ d: iso(daysAgo(i * 30)).slice(0, 10), p: Math.max(1, p) });
  }
  return pts;
}


const SLUGS = ['smartphones', 'laptops', 'audio', 'wearables', 'tablets', 'gaming'];

/** Inserts the sample products (skips names that already exist). Returns how many were added. */
export async function loadDemoProducts(store) {
  const cats = await store.list('categories'); const bySlug = new Map(cats.map((c) => [c.slug, c.id]));
  const have = new Set((await store.list('products')).map((p) => p.name));
  let added = 0;
  for (const [pi, [name, brand, category, img, description, rating, review_count, badge, badge_color, views, specs, sources]] of PRODUCTS.entries()) {
    const category_id = bySlug.get(SLUGS[category - 1]);
    if (have.has(name) || !category_id) continue;
    const q = encodeURIComponent(name);
    await store.insert('products', {
      name, brand, category_id, image: U(img), description, rating, review_count, badge, badge_color, views, is_active: true, created_at: iso(daysAgo(120 - pi * 7)),
      specs: Object.entries(specs).map(([k, v]) => ({ k, v })),
      sources: sources.map(([platform, price, original_price, shipping, delivery_days, seller, srating], si) => ({
        platform, icon: ICON[platform] || '🏪', price, original_price, currency: 'PKR', availability: 'in_stock', shipping, delivery_days, seller, rating: srating,
        url: (STORE_LINKS[platform] || ((x) => `https://www.google.com/search?q=${x}`))(q), history: history(price, original_price, (pi + 1) * 31 + si * 7), updated_at: iso(daysAgo(si)),
      })),
    });
    added++;
  }
  return added;
}
