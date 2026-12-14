import { parseEtsy } from './lib/scrapers/etsy.js';

// Test with hardcoded JSON-LD HTML (like the actual test does)
const etsyHtml = `<script type="application/ld+json">{ "@type":"ItemList","itemListElement":[{"@type":"Product","name":"Handmade leather headphone stand","brand":{"name":"Demo"}, "image":["https://i.etsystatic.com/p.jpg"], "aggregateRating":{"ratingValue":"4.8","reviewCount":"21"}, "offers":{"@type":"Offer","price":"25.99","priceCurrency":"USD","seller":{"name":"DemoShop"}},"url":"https://www.etsy.com/listing/777/handmade"}]}</script>`;

try { 
  const et = parseEtsy(etsyHtml, "https://www.etsy.com/");
  console.log("Result:", et);
  console.log("Title includes headphone stand:", et[0]?.title?.includes("headphone stand"));
  console.log("Price:", et[0]?.price);
  console.log("Review count:", et[0]?.review_count);
  console.log("Expected price: 25.99, match:", et[0]?.price === 25.99);
  console.log("Expected review count: 21, match:", et[0]?.review_count === 21);
} catch(e) { 
  console.error("Error:", e.message); 
}