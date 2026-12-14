// Minimal first-run data: the 6 categories and ONE admin account. No fake products, users or payments.
import { hashPassword } from './auth.js';
import { emailKey } from '../public/js/validators.js';
import { isDuplicate } from './util.js';

const U = (id) => `https://images.unsplash.com/${id}?w=600&q=80`;
export const CATEGORIES = [
  ['Smartphones', 'smartphones', '📱', 'Mobile phones and accessories', 'photo-1511707171634-5f897ff02aa9'],
  ['Laptops', 'laptops', '💻', 'Notebooks, ultrabooks and gaming laptops', 'photo-1541807084-5c52b6b3adef'],
  ['Audio', 'audio', '🎧', 'Headphones, earbuds and speakers', 'photo-1505740420928-5e560c06d30e'],
  ['Wearables', 'wearables', '⌚', 'Smart watches and fitness bands', 'photo-1434493789847-2f02dc6ca35d'],
  ['Tablets', 'tablets', '📟', 'iPads and Android tablets', 'photo-1544244015-0df4b3ffc6b0'],
  ['Gaming', 'gaming', '🎮', 'Consoles, accessories and PC gaming', 'photo-1578303512597-81e6cc155b3e'],
];

export const DEFAULT_ADMIN = { email: 'admin@smartcompare.com', password: 'admin123' };

// Albert's built-in knowledge base (retrieved with keyword scoring; edit in Admin → Albert).
// Every answer is about the site or shopping in general — Albert never invents live prices.
export const ALBERT_KNOWLEDGE = [
  { key: 'what-is-smartcompare', question: 'What is SmartCompare?', answer_en: 'SmartCompare compares one product across Amazon, eBay, Etsy, Shopify and local stores. It scrapes public product pages, groups the same item across sites and gives each offer a 0–100 Smart Score (price 35%, rating 30%, reviews 15%, discount 10%, shipping 10%).', answer_ur: 'SmartCompare ek hi product ko Amazon, eBay, Etsy, Shopify aur local stores par compare karta hai. Yeh public pages se prices laata hai, same product ko group karta hai aur har offer ko 0–100 Smart Score deta hai (price 35%, rating 30%, reviews 15%, discount 10%, shipping 10%).', tags: 'site,about,smartcompare,intro' },
  { key: 'how-compare-by-name', question: 'How do I compare by product name?', answer_en: 'Open the Compare page, keep the Name tab selected and type a product such as “Sony WH-1000XM5”. SmartCompare searches the scraped store sources and shows the same product side by side. Add up to five products to the comparison tray.', answer_ur: 'Compare page kholein, Name tab par product ka naam likhein jaise “Sony WH-1000XM5”. SmartCompare scrape kiye gaye stores mein search karke same product side by side dikhata hai. Comparison tray mein paanch products tak add kar sakte hain.', tags: 'compare,name,how,search' },
  { key: 'how-compare-by-link', question: 'How do I compare using a product link?', answer_en: 'On the Compare page choose Product link and paste one, two or three product URLs. With two or three links they appear directly in the comparison table; with one link SmartCompare also looks for the same item on the other stores.', answer_ur: 'Compare page par Product link tab chunein aur ek, do ya teen product links paste karein. Do ya teen links seedha comparison table mein aa jate hain; ek link ho to SmartCompare wahi product baqi stores par bhi dhoondta hai.', tags: 'compare,link,url,how' },
  { key: 'how-smart-score', question: 'What is the Smart Score?', answer_en: 'The Smart Score is a weighted 0–100 score for each offer: price 35%, rating 30%, review count 15%, discount 10% and shipping 10%. The cheapest offer is marked Best price and the highest score is shown as Best value in comparisons.', answer_ur: 'Smart Score har offer ke liye 0–100 score hai: price 35%, rating 30%, reviews 15%, discount 10% aur shipping 10%. Sab se sasta offer Best price aur sab se zyada score Best value dikhaya jata hai.', tags: 'score,smart score,rating,formula' },
  { key: 'where-do-prices-come-from', question: 'Where do the prices come from?', answer_en: 'Prices come from public product pages (JSON-LD, Open Graph and visible HTML) and optional store APIs when configured. Every result stores its source URL and fetch time. Prices change often, so always confirm on the store before buying. Albert never invents a price.', answer_ur: 'Prices public product pages (JSON-LD, Open Graph aur visible HTML) aur agar configured ho to store APIs se aati hain. Har result ke sath source URL aur fetch time save hota hai. Prices badalti rehti hain, khareedne se pehle store par confirm karein. Albert kabhi price nahi banata.', tags: 'prices,source,scraping,trust' },
  { key: 'which-stores', question: 'Which stores are supported?', answer_en: 'The scraper supports Amazon, eBay, Etsy, Shopify and generic stores that expose JSON-LD or Open Graph product data. Local Pakistani stores can be added to the catalogue by an admin. Some sites block automated access; those simply return no offers.', answer_ur: 'Scraper Amazon, eBay, Etsy, Shopify aur un stores ko support karta hai jo JSON-LD ya Open Graph product data dete hain. Local Pakistani stores admin catalogue mein add kar sakta hai. Kuch sites automated access block karti hain; un se koi offer nahi aata.', tags: 'stores,platforms,amazon,ebay,etsy,shopify' },
  { key: 'how-price-alert', question: 'How do price alerts work?', answer_en: 'Open a catalogue product, press Track price and enter your target. When the lowest price reaches it you get an in-app notification. Alerts need a free account; the Free plan allows up to three alerts.', answer_ur: 'Catalogue product kholein, Track price dabayen aur target price likhein. Jab lowest price wahan pohanchti hai to in-app notification milta hai. Alerts ke liye free account chahiye; Free plan mein teen alerts tak.', tags: 'alert,tracking,notification,price drop' },
  { key: 'privacy-and-safety', question: 'Is my data safe?', answer_en: 'Passwords are hashed with scrypt, sessions use secure HttpOnly cookies, and API keys saved in the admin panel are encrypted with AES-256-GCM. Scraping respects robots.txt, rate limits and timeouts, and never bypasses a captcha or login wall.', answer_ur: 'Passwords scrypt se hash hote hain, sessions secure HttpOnly cookies par chalte hain, aur admin panel mein save API keys AES-256-GCM se encrypt hoti hain. Scraping robots.txt, rate limits aur timeouts ka ehtiram karti hai aur kabhi captcha ya login wall bypass nahi karti.', tags: 'privacy,security,safe,data' },
  { key: 'albert-capabilities', question: 'What can Albert do?', answer_en: 'Albert is the SmartCompare assistant. It answers site questions, explains shopping and tech terms, recommends catalogue products by budget, compares products, calculates currency/discounts and can look up general facts. It answers in English and Roman Urdu and says honestly when it does not know.', answer_ur: 'Albert SmartCompare ka assistant hai. Yeh site ke sawalat, shopping aur tech terms, budget ke hisab se products, comparison, currency/discount calculation aur aam maloomat ka jawab deta hai. English aur Roman Urdu mein jawab deta hai aur jab maloom na ho to saaf kehta hai.', tags: 'albert,assistant,capabilities,help' },
  { key: 'difference-ram-storage', question: 'What is the difference between RAM and storage?', answer_en: 'RAM is short-term working memory: more RAM lets you keep more apps open smoothly. Storage (ROM/SSD) keeps your photos, apps and files permanently. For a phone 8 GB RAM and 128 GB storage is a good minimum today.', answer_ur: 'RAM working memory hai: zyada RAM se zyada apps smoothly khuli rehti hain. Storage (ROM/SSD) aap ki photos, apps aur files permanently rakhta hai. Aaj kal phone ke liye 8 GB RAM aur 128 GB storage acha minimum hai.', tags: 'ram,storage,memory,phone,laptop' },
];

export async function seedBasics(store) {
  if ((await store.count('categories')) === 0) {
    for (const [i, [name, slug, icon, description, img]] of CATEGORIES.entries()) {
      try { await store.insert('categories', { name, slug, icon, description, image: U(img), sort_order: i + 1, is_active: true }); }
      catch (e) { if (!isDuplicate(e)) throw e; }       // another server instance seeded at the same moment
    }
  }
  if ((await store.count('users')) === 0) {
    const email = (process.env.ADMIN_EMAIL || DEFAULT_ADMIN.email).trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || DEFAULT_ADMIN.password;
    try { await store.insert('users', { name: 'Administrator', email, email_key: emailKey(email), password: await hashPassword(password), role: 'admin', plan: 'premium', is_active: true }); }
    catch (e) { if (!isDuplicate(e)) throw e; }
  }
  if ((await store.count('albert')) === 0) {
    for (const k of ALBERT_KNOWLEDGE) {
      try { await store.insert('albert', k); }
      catch (e) { if (!isDuplicate(e)) throw e; }
    }
  }
  if (process.env.SEED_DEMO === '1') { const { loadDemoProducts } = await import('./demo-data.js'); await loadDemoProducts(store); }
}
