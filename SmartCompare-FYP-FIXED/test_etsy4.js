// Debug Etsy JSON-LD parsing
const etsyHtml = `<script type="application/ld+json">{ "@type":"ItemList","itemListElement":[{"@type":"Product","name":"Handmade leather headphone stand","brand":{"name":"Demo"}, "image":["https://i.etsystatic.com/p.jpg"], "aggregateRating":{"ratingValue":"4.8","reviewCount":"21"}, "offers":{"@type":"Offer","price":"25.99","priceCurrency":"USD","seller":{"name":"DemoShop"}},"url":"https://www.etsy.com/listing/777/handmade"}]}</script>`;

// Check regex match
const regex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
const matches = etsyHtml.matchAll(regex);

console.log("Full HTML:", etsyHtml.substring(0, 200));
console.log("\nRegex matches count:", matches.length);

for (const m of matches) {
  console.log("\nFull match:", m[0].substring(0, 100));
  console.log("Group 1 (content):", m[1] ? m[1].substring(0, 200) : 'undefined');
  
  try {
    const data = JSON.parse(m[1].trim());
    console.log("Parsed data @type:", data?.['@type']);
    console.log("Parsed data name:", data?.itemListElement?.[0]?.['@type'] === 'Product' ? data.itemListElement[0].name : 'N/A');
    console.log("Parsed reviewCount:", data.itemListElement?.[0]?.aggregateRating?.reviewCount);
  } catch(e) {
    console.error("JSON parse error:", e.message);
  }
}