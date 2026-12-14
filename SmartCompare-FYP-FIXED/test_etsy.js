import { parseEtsy } from './lib/scrapers/etsy.js';

const etsyHtml = `<script type="application/ld+json">{ "": "" }</script>`;
try { 
  const et = parseEtsy(etsyHtml, "https://www.etsy.com/");
  console.log("Result:", et);
  console.log("Title includes headphone stand:", et[0]?.title?.includes("headphone stand"));
  console.log("Price:", et[0]?.price);
  console.log("Review count:", et[0]?.review_count);
} catch(e) { 
  console.error("Error:", e.message); 
}