// ─────────────────────────────────────────────────────────────────────────────
//  OPTIONAL: API keys can be written here.
//
//  ⚠  If your GitHub repository is PUBLIC, anything written in this file becomes public and
//     bots will steal the keys. For a public repo use ONE of these safer ways instead:
//        1) Admin panel  →  API Keys   (saved encrypted in your database)  ← easiest
//        2) Vercel → Project → Settings → Environment Variables
//
//  Priority order:  Admin panel  >  Environment variable  >  this file.
//  Leave a value as '' (empty) when you do not have that key.
// ─────────────────────────────────────────────────────────────────────────────
export default {
  // Amazon Creators API (replaces the retired PA-API 5) – Amazon Associates → Tools → Creators API
  AMAZON_CREATORS_CLIENT_ID: '',
  AMAZON_CREATORS_CLIENT_SECRET: '',
  AMAZON_PARTNER_TAG: '',
  AMAZON_CREATORS_VERSION: '',      // 3.1 (US/CA/MX/BR) · 3.2 (EU/UK/IN/AE) · 3.3 (JP/SG/AU)
  AMAZON_MARKETPLACE: '',           // e.g. www.amazon.com

  // eBay Browse API – developer.ebay.com → Application Keys (Production)
  EBAY_CLIENT_ID: '',
  EBAY_CLIENT_SECRET: '',
  EBAY_MARKETPLACE: '',             // e.g. EBAY_US

  // Etsy Open API v3 – etsy.com/developers → Your Apps
  ETSY_API_KEY: '',
  ETSY_SHARED_SECRET: '',

  // Shopify: no key needed. Stores whose products are searched by name (comma separated)
  SHOPIFY_STORES: '',

  // AI for the chatbot + photo search. You only need ONE of these (Gemini has a free tier).
  AI_PROVIDER: '',                  // auto | gemini | anthropic | groq | openrouter | openai
  GEMINI_API_KEY: '',
  ANTHROPIC_API_KEY: '',
  GROQ_API_KEY: '',
  OPENROUTER_API_KEY: '',
  OPENAI_API_KEY: '',
};
