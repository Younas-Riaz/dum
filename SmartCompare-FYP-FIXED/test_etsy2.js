import { fetchSearchPage } from './lib/scrapers/generic.js';

const url = 'https://www.etsy.com/search?q=headphones';
try { 
  const { html } = await fetchSearchPage(url, 'etsy', { timeout: 8000 });
  console.log("HTML length:", html.length);
  console.log("HTML starts with:", html.substring(0, 200));
  
  // Check for JSON-LD scripts
  const scripts = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  console.log("JSON-LD scripts found:", scripts?.length);
  
  if (scripts) {
    for (const s of scripts) {
      console.log("Script content (first 100):", s.substring(0, 100));
    }
  }
} catch(e) { 
  console.error("Error:", e.message); 
}