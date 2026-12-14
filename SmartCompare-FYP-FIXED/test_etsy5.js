// Debug parseEtsy function step by step
const etsyHtml = `<script type="application/ld+json">{ "@type":"ItemList","itemListElement":[{"@type":"Product","name":"Handmade leather headphone stand","brand":{"name":"Demo"}, "image":["https://i.etsystatic.com/p.jpg"], "aggregateRating":{"ratingValue":"4.8","reviewCount":"21"}, "offers":{"@type":"Offer","price":"25.99","priceCurrency":"USD","seller":{"name":"DemoShop"}},"url":"https://www.etsy.com/listing/777/handmade"}]}</script>`;

const offers = [];
const regex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
let m;

while ((m = regex.exec(etsyHtml)) !== null) {
  let data; 
  try { data = JSON.parse(m[1].trim()); } catch { continue; }
  console.log("Parsed data:", JSON.stringify(data).substring(0, 200));
  
  const queue = [data];
  const seen = new Set();
  
  while (queue.length) {
    const n = queue.shift();
    console.log("Processing node, @type:", n?.['@type']);
    
    if (!n || typeof n !== 'object' || seen.has(n)) { console.log("  Skipping: null/seen"); continue; }
    seen.add(n);
    
    if (n['@type'] === 'Product' || (Array.isArray(n['@type']) && n['@type'].includes('Product'))) {
      console.log("  -> Found Product node!");
      const offer = Array.isArray(n.offers) ? n.offers[0] : n.offers;
      const price = Number(offer?.price !== undefined ? offer?.price : offer?.lowPrice || 0);
      console.log("  -> Product name:", n.name);
      console.log("  -> Price:", price);
      console.log("  -> reviewCount:", n.aggregateRating && n.aggregateRating.reviewCount);
      
      if (n.name && price > 0) {
        const ratingVal = n.aggregateRating && n.aggregateRating.ratingValue !== undefined ? n.aggregateRating.ratingValue : null;
        const reviewCountVal = n.aggregateRating && n.aggregateRating.reviewCount !== undefined ? n.aggregateRating.reviewCount : 0;
        offers.push({
          platform: 'Etsy', title: n.name, brand: typeof n.brand === 'string' ? n.brand : n.brand?.name || '',
          image: typeof n.image === 'string' ? n.image : n.image?.[0]?.url || n.image?.[0] || '', price,
          currency: offer?.priceCurrency || 'USD', rating: ratingVal,
          review_count: reviewCountVal, availability: 'in_stock',
          url: n.url || '', seller: offer?.seller?.name || '', condition: 'New', source: 'scrape', source_url: '', fetched_at: new Date().toISOString(),
        });
        console.log("  -> Pushes offer to results");
      }
    }
    
    if (n['@graph']) { console.log("  -> Pushing @graph"); queue.push(n['@graph']); }
    if (n.itemListElement) { console.log("  -> Pushing itemListElement, length:", n.itemListElement.length); queue.push(n.itemListElement); }
  }
}

console.log("\nFinal offers count:", offers.length);
console.log("Offers:", offers);