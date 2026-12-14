// Albert offline brain: shopping glossary, "X vs Y" explanations, buying guides, calculators and unit conversion.
// Works without any API key, in English and Roman Urdu.

const G = (keys, title, en, ur) => ({ keys, title, en, ur });

export const GLOSSARY = [
  G(['ram', 'random access memory'], 'RAM', 'RAM is the working memory of a phone or computer. More RAM (for example 8-16 GB) lets you keep many apps open without slowing down. It is different from storage, which keeps your files.', 'RAM device ki working memory hoti hai. Jitni zyada RAM (jaise 8-16 GB), utni asani se kai apps ek saath chalti hain. Yeh storage se alag hai, storage mein aap ki files save hoti hain.'),
  G(['rom', 'internal storage', 'storage'], 'Storage', 'Storage is where apps, photos and files are saved permanently. 128 GB is the practical minimum for a phone today; 256 GB or more if you shoot lots of video.', 'Storage woh jagah hai jahan apps, photos aur files hamesha ke liye save hoti hain. Aaj kal phone mein kam az kam 128 GB theek hai; zyada video banate hon to 256 GB ya us se zyada lein.'),
  G(['ssd', 'solid state drive'], 'SSD', 'An SSD saves data on flash chips. It is much faster than an HDD, silent and shock-resistant, so Windows starts in seconds. For a laptop it is the best upgrade you can pay for.', 'SSD data ko flash chips par save karti hai. Yeh HDD se bohat tez, khamosh aur jhatkon se mehfooz hoti hai, is liye Windows kuch seconds mein start ho jati hai. Laptop ke liye SSD sab se behtareen upgrade hai.'),
  G(['hdd', 'hard disk', 'hard drive'], 'HDD', 'An HDD stores data on spinning magnetic disks. It is cheap per gigabyte and good for big backups, but slow and sensitive to drops.', 'HDD data ko ghoomti magnetic disks par save karti hai. Yeh sasti hoti hai aur bari backups ke liye theek hai, magar slow hai aur girne se kharab ho sakti hai.'),
  G(['cpu', 'processor', 'chipset', 'soc'], 'Processor (CPU / chipset)', 'The processor is the brain of the device. Newer generations and higher tiers (for example Core i7, Ryzen 7, Snapdragon 8) are faster and use less battery. Compare the generation, not just the name.', 'Processor device ka dimagh hota hai. Nayi generation aur ooncha tier (jaise Core i7, Ryzen 7, Snapdragon 8) zyada tez hota hai aur battery kam khata hai. Sirf naam nahi, generation bhi dekhein.'),
  G(['gpu', 'graphics card', 'graphics'], 'GPU (graphics)', 'The GPU draws images and video. For gaming and video editing choose a dedicated GPU (for example an NVIDIA RTX card); for office work built-in graphics is enough.', 'GPU tasveer aur video draw karta hai. Gaming aur video editing ke liye alag (dedicated) GPU lein (jaise NVIDIA RTX); daftar ke kaam ke liye built-in graphics kaafi hai.'),
  G(['oled'], 'OLED', 'In an OLED screen every pixel makes its own light, so blacks are truly black, colours are vivid and contrast is excellent. It can cost more and may suffer burn-in if a static image stays for very long.', 'OLED screen mein har pixel apni roshni khud banata hai, is liye kala rang waqai kala, rang shokh aur contrast bohat acha hota hai. Yeh mehnga ho sakta hai aur bohat der ek hi tasveer rakhne se burn-in ka khatra hota hai.'),
  G(['amoled'], 'AMOLED', 'AMOLED is the OLED type used in most phones. It gives deep blacks, bright colours and saves battery with dark themes.', 'AMOLED woh OLED hai jo aksar phones mein hota hai. Gehra kala, tez rang, aur dark theme se battery bhi bachti hai.'),
  G(['lcd', 'ips', 'ips lcd'], 'LCD / IPS', 'LCD screens use a backlight. IPS is the better LCD type with wide viewing angles and accurate colours. It is cheaper than OLED but blacks look greyish.', 'LCD screen mein backlight hoti hai. IPS behtar LCD hai jis mein dekhne ka zaviya wasi aur rang durust hotay hain. Yeh OLED se sasta hai magar kala rang halka grey lagta hai.'),
  G(['refresh rate', 'hz', '120hz', '90hz', '144hz'], 'Refresh rate', 'Refresh rate (Hz) is how many times the screen updates per second. 60 Hz is normal; 90-120 Hz makes scrolling and games feel smoother; 144 Hz and above is for gaming.', 'Refresh rate (Hz) batata hai ke screen ek second mein kitni dafa update hoti hai. 60 Hz normal hai; 90-120 Hz mein scrolling aur games zyada smooth lagte hain; 144 Hz aur us se zyada gaming ke liye hai.'),
  G(['resolution', 'fhd', 'full hd', '4k', 'qhd', 'hd'], 'Screen resolution', 'Resolution is the number of pixels. Full HD (1920x1080) is a good standard, 2K/QHD is sharper and 4K is very sharp but needs more power and battery.', 'Resolution pixels ki tadaad hoti hai. Full HD (1920x1080) acha standard hai, 2K/QHD zyada saaf hai aur 4K bohat saaf hai magar zyada power aur battery lagti hai.'),
  G(['nits', 'brightness'], 'Nits (brightness)', 'Nits measure screen brightness. 400-500 nits is fine indoors; 800+ nits is easy to read in sunlight.', 'Nits screen ki roshni naapte hain. Ghar ke andar 400-500 nits theek hain; 800+ nits dhoop mein bhi saaf nazar aate hain.'),
  G(['mah', 'battery capacity', 'milliamp hour'], 'mAh (battery capacity)', 'mAh shows how much charge a battery holds. Bigger usually means longer use, but the processor and screen also matter. Around 4500-5000 mAh gives about a day or more on a phone.', 'mAh batata hai ke battery kitna charge rakhti hai. Zyada mAh aam tor par zyada chalta hai, magar processor aur screen bhi ahmiyat rakhte hain. Phone mein 4500-5000 mAh se aam tor par poora din ya zyada chal jata hai.'),
  G(['fast charging', 'charging speed', 'supervooc', 'turbo charging'], 'Fast charging', 'Fast charging refills the battery quickly, for example 0-50% in about 20-30 minutes with 65 W or more. You need the supported charger, which is sometimes not in the box.', 'Fast charging battery jaldi bharti hai, jaise 65 W ya zyada par 0-50% takreeban 20-30 minute mein. Is ke liye supported charger chahiye, jo kabhi kabhi dabbe mein nahi hota.'),
  G(['wireless charging', 'qi charging'], 'Wireless charging', 'Wireless (Qi) charging lets you charge by placing the device on a pad. It is convenient but slower and warmer than a cable.', 'Wireless (Qi) charging mein device pad par rakhne se charge hota hai. Yeh aasaan hai magar cable se slow hai aur zyada garam hota hai.'),
  G(['usb c', 'usb-c', 'type c', 'type-c'], 'USB-C', 'USB-C is the modern reversible connector used for charging, data and video on phones, laptops and tablets. One cable can do everything.', 'USB-C naya, dono taraf lagne wala connector hai jo phones, laptops aur tablets mein charging, data aur video ke liye istemal hota hai. Ek hi cable sab kaam kar leti hai.'),
  G(['5g'], '5G', '5G is the newest mobile network: faster downloads and lower delay than 4G. It only helps if your network provider has 5G coverage in your city.', '5G naya mobile network hai: 4G se tez download aur kam delay. Yeh tab hi kaam aata hai jab aap ke shehar mein network company ki 5G coverage ho.'),
  G(['4g', 'lte'], '4G / LTE', '4G (LTE) is the mobile data standard used almost everywhere today. It is fast enough for video calls and streaming.', '4G (LTE) mobile data ka woh standard hai jo aaj lagbhag har jagah chalta hai. Video call aur streaming ke liye kaafi tez hai.'),
  G(['wifi 6', 'wi-fi 6', 'wifi6', 'wifi 7', 'wi-fi 7'], 'Wi-Fi 6 / 7', 'Wi-Fi 6 and 7 are newer Wi-Fi versions with higher speed and better performance when many devices share one router. You need a compatible router to benefit.', 'Wi-Fi 6 aur 7 naye Wi-Fi versions hain jin mein speed zyada aur kai devices ke saath bhi behtar performance milti hai. Fayda lene ke liye compatible router chahiye.'),
  G(['bluetooth'], 'Bluetooth', 'Bluetooth connects wireless headphones, watches and speakers. Newer versions (5.x) have better range, speed and battery use.', 'Bluetooth se wireless headphones, watches aur speakers jurte hain. Naye versions (5.x) mein range, speed aur battery ka behtar istemal hota hai.'),
  G(['nfc'], 'NFC', 'NFC is a short-range wireless chip used for tap-to-pay, digital cards and quick pairing.', 'NFC chhoti range ki wireless chip hai jo tap karke payment, digital cards aur jaldi pairing ke liye istemal hoti hai.'),
  G(['anc', 'noise cancelling', 'noise canceling', 'active noise cancellation'], 'ANC (noise cancelling)', 'ANC headphones use microphones to cancel outside noise such as traffic or fans. It is great for travel and study, and good ANC costs more.', 'ANC headphones microphones se bahar ka shor (traffic, pankhay) kam kar dete hain. Safar aur parhai ke liye bohat acha hai, aur acha ANC mehnga hota hai.'),
  G(['codec', 'ldac', 'aptx', 'aac'], 'Bluetooth codec (LDAC, aptX, AAC)', 'A codec decides how audio is compressed over Bluetooth. LDAC and aptX HD give better quality, AAC is best on iPhone. Both the phone and the headphones must support it.', 'Codec tay karta hai ke Bluetooth par awaaz kaise compress hoti hai. LDAC aur aptX HD behtar quality dete hain, AAC iPhone par behtar hai. Phone aur headphones dono ko support karna chahiye.'),
  G(['ip68', 'ip67', 'ip rating', 'water resistance', 'waterproof'], 'IP rating (water resistance)', 'The IP rating shows dust and water protection. IP67 and IP68 survive splashes and short dips in water. It is not a licence to swim with the phone, and warranty may not cover water damage.', 'IP rating dhool aur paani se hifazat batati hai. IP67 aur IP68 chheentay aur chand der paani mein girne se bach jate hain. Iska matlab yeh nahi ke phone le kar tairain, aur warranty paani ke nuqsan ko cover nahi karti.'),
  G(['megapixel', 'megapixels', 'mp'], 'Megapixels (MP)', 'Megapixels count the pixels in a photo. More MP is not always better: sensor size, lens quality and software matter more than a 200 MP label.', 'Megapixels photo ke pixels ki tadaad hai. Zyada MP hamesha behtar nahi: sensor ka size, lens ki quality aur software 200 MP ke label se zyada ahmiyat rakhte hain.'),
  G(['ois', 'eis', 'image stabilization', 'stabilization'], 'OIS / EIS (stabilisation)', 'OIS (optical) uses a moving lens to reduce shake and gives sharper low-light photos. EIS (electronic) does it in software, mainly for video.', 'OIS (optical) mein lens hilti hai jis se hath ka hilna kam hota hai aur raat ki photos saaf aati hain. EIS (electronic) software se yahi kaam karta hai, khaas tor par video mein.'),
  G(['optical zoom'], 'Optical zoom', 'Optical zoom uses a real lens to get closer without losing quality. Digital zoom just crops the picture and loses detail.', 'Optical zoom asli lens se qareeb laata hai aur quality kharab nahi hoti. Digital zoom sirf tasveer ko crop karta hai aur tafseel kam ho jati hai.'),
  G(['hdr'], 'HDR', 'HDR shows brighter highlights and darker shadows with more colour range. It needs HDR content and an HDR screen.', 'HDR mein roshan hissay zyada roshan aur andheray hissay zyada gehre nazar aate hain, rang ki range bhi zyada hoti hai. Is ke liye HDR content aur HDR screen chahiye.'),
  G(['warranty', 'guarantee'], 'Warranty', 'Warranty is the seller or brand promise to repair or replace a faulty product for a set time. Check if it is an official brand warranty or only a shop warranty, and keep the invoice.', 'Warranty seller ya brand ka waada hai ke kharabi par ek muqarrara muddat tak repair ya replace karenge. Dekhein ke yeh official brand warranty hai ya sirf dukaan ki, aur invoice sambhal kar rakhein.'),
  G(['refurbished', 'renewed', 'open box'], 'Refurbished', 'A refurbished product was used or returned, then tested and repaired by the seller. It is cheaper than new but quality depends on the seller, so check the warranty and the return policy.', 'Refurbished product pehle istemal ya wapas ho chuka hota hai, phir seller usay test aur theek karta hai. Naye se sasta hota hai magar quality seller par munhasir hai, is liye warranty aur return policy zaroor dekhein.'),
  G(['esim', 'dual sim'], 'eSIM / dual SIM', 'Dual SIM lets one phone use two numbers. eSIM is a digital SIM with no plastic card, but your network provider must support it.', 'Dual SIM se ek phone mein do number chalte hain. eSIM plastic card ke baghair digital SIM hai, magar network company ka support zaroori hai.'),
  G(['ppi', 'pixel density'], 'PPI (pixel density)', 'PPI is how many pixels fit in one inch of the screen. Above about 300 PPI text looks sharp to most eyes.', 'PPI ka matlab hai screen ke ek inch mein kitne pixels hain. Takreeban 300 PPI se zyada par text aam aankh ko saaf nazar aata hai.'),
  G(['thunderbolt'], 'Thunderbolt', 'Thunderbolt is a very fast USB-C port for external drives, monitors and docks. Helpful for creators and heavy users.', 'Thunderbolt bohat tez USB-C port hai jo external drives, monitors aur docks ke liye hai. Creators aur heavy users ke liye mufeed hai.'),
  G(['ddr4', 'ddr5'], 'DDR4 / DDR5', 'DDR5 is the newer, faster type of computer memory than DDR4. It helps most in demanding apps and games; the laptop or motherboard must support it.', 'DDR5 computer memory ki nayi aur DDR4 se tez qisam hai. Bhari apps aur games mein zyada fayda deti hai; laptop ya motherboard ka support zaroori hai.'),
  G(['nvme'], 'NVMe', 'NVMe is a very fast kind of SSD that connects directly to the processor. It is several times faster than older SATA SSDs.', 'NVMe bohat tez SSD hai jo seedha processor se jurti hai. Purani SATA SSD se kai guna tez hoti hai.'),
  G(['smart score', 'smartscore'], 'Smart Score', 'Smart Score is SmartCompare\'s 0-100 rating of an offer: price 35%, customer rating 30%, number of reviews 15%, discount 10% and shipping 10%. It shows the best overall deal, not only the cheapest.', 'Smart Score SmartCompare ka 0-100 ka score hai: price 35%, rating 30%, reviews 15%, discount 10% aur shipping 10%. Yeh sirf sasta nahi, behtareen deal batata hai.'),
  G(['affiliate link', 'affiliate'], 'Affiliate link', 'An affiliate link is a store link that pays the website a small commission when you buy. It never changes the price you pay.', 'Affiliate link woh store link hai jis se khareedne par website ko chhota sa commission milta hai. Is se aap ki price kabhi nahi badalti.'),
];

const D = (a, b, title, en, ur) => ({ a, b, title, en, ur });
export const DIFFS = [
  D(['ssd'], ['hdd'], 'SSD vs HDD', 'SSD is far faster, silent and tougher but costs more per GB. HDD is cheaper for big storage but slow. Choose an SSD for your main drive and add an HDD only for bulk backups.', 'SSD bohat tez, khamosh aur mazboot hai magar per GB mehngi hai. HDD bari storage ke liye sasti hai magar slow. Main drive ke liye SSD lein, HDD sirf bari backups ke liye.'),
  D(['oled'], ['lcd', 'ips'], 'OLED vs LCD/IPS', 'OLED has perfect blacks, richer colour and thinner panels; LCD/IPS is cheaper, very bright and has no burn-in risk. For movies and phones OLED looks better; for budget and office work IPS is fine.', 'OLED mein kala rang perfect, rang shokh aur panel patla hota hai; LCD/IPS sasta, bohat roshan aur burn-in ke khatre se pak hota hai. Movies aur phone ke liye OLED behtar, budget aur daftar ke kaam ke liye IPS theek hai.'),
  D(['oled'], ['amoled'], 'OLED vs AMOLED', 'AMOLED is a type of OLED (active-matrix OLED) used in phones and watches. In practice they look the same; the label mostly shows the usage.', 'AMOLED, OLED ki hi ek qisam hai (active-matrix OLED) jo phones aur watches mein hoti hai. Amal mein dono ek jaise lagte hain.'),
  D(['4g'], ['5g'], '4G vs 5G', '5G gives higher speed and lower delay, but only where your network has 5G. 4G is enough for most daily use and phones with only 4G are cheaper.', '5G zyada speed aur kam delay deta hai, magar sirf wahan jahan network ki 5G coverage ho. Rozmarra ke liye 4G kaafi hai aur sirf 4G wale phones sastay hotay hain.'),
  D(['ram'], ['storage', 'rom'], 'RAM vs storage', 'RAM is short-term memory for running apps; storage is long-term space for files and apps. More RAM = smoother multitasking, more storage = more photos, videos and apps.', 'RAM apps chalane ki short-term memory hai; storage files aur apps ki long-term jagah. Zyada RAM = behtar multitasking, zyada storage = zyada photos, videos aur apps.'),
  D(['usb c', 'usb-c', 'type c'], ['lightning'], 'USB-C vs Lightning', 'USB-C is a universal, faster connector now used by most devices (including newer iPhones). Lightning is Apple\'s older connector with slower data speeds.', 'USB-C aam aur tez connector hai jo ab zyadatar devices (naye iPhones samet) mein hai. Lightning Apple ka purana connector hai jis ki data speed kam hai.'),
  D(['ddr4'], ['ddr5'], 'DDR4 vs DDR5', 'DDR5 is faster and more efficient than DDR4 but costs more and needs a compatible system. For normal use DDR4 is still fine.', 'DDR5, DDR4 se tez aur behtar hai magar mehnga hai aur compatible system chahiye. Aam istemal ke liye DDR4 ab bhi theek hai.'),
];

const GUIDE_STEPS = (en, ur) => ({ en, ur });
export const GUIDES = {
  phone: GUIDE_STEPS(['Display: AMOLED/OLED with 90-120 Hz feels best', 'Battery: 4500-5000 mAh or more, plus fast charging', 'Camera: judge real sample photos, not only megapixels', 'RAM and storage: at least 6-8 GB RAM and 128 GB storage', 'Software updates: 3+ years of updates, and a warranty from the brand'], ['Display: AMOLED/OLED aur 90-120 Hz sab se behtar', 'Battery: 4500-5000 mAh ya zyada, saath fast charging', 'Camera: sirf megapixels nahi, asli sample photos dekhein', 'RAM aur storage: kam az kam 6-8 GB RAM aur 128 GB storage', 'Software updates: 3+ saal ke updates aur brand ki warranty']),
  laptop: GUIDE_STEPS(['Processor: a recent Core i5/Ryzen 5 or better for most users', 'RAM: 16 GB is the comfortable minimum today', 'Storage: an SSD (NVMe) of 512 GB or more', 'Screen: Full HD IPS or OLED, 300+ nits', 'Battery, weight and keyboard: try them if you travel or type a lot; keep the warranty'], ['Processor: aksar users ke liye naya Core i5/Ryzen 5 ya behtar', 'RAM: aaj kal 16 GB aaraam deh minimum hai', 'Storage: 512 GB ya zyada SSD (NVMe)', 'Screen: Full HD IPS ya OLED, 300+ nits', 'Battery, wazan aur keyboard: safar ya zyada typing ho to zaroor dekhein; warranty rakhein']),
  headphone: GUIDE_STEPS(['Type: over-ear for comfort and bass, in-ear for sport and travel', 'ANC: worth it for commuting and study', 'Battery: 30+ hours for over-ear, 6+ hours for earbuds', 'Codec and mic: LDAC/AAC for quality, good mic for calls', 'Fit and comfort: wear them for a while if you can'], ['Qisam: aaraam aur bass ke liye over-ear, sport aur safar ke liye in-ear', 'ANC: safar aur parhai ke liye faida mand', 'Battery: over-ear mein 30+ ghantay, earbuds mein 6+ ghantay', 'Codec aur mic: quality ke liye LDAC/AAC, call ke liye acha mic', 'Fit aur aaraam: mumkin ho to kuch der pehen kar dekhein']),
  watch: GUIDE_STEPS(['Compatibility: Apple Watch needs an iPhone; Wear OS and Samsung work best with Android', 'Battery: 1-2 days (smart) or a week+ (fitness band)', 'Health sensors: heart rate, SpO2, sleep; ECG only if you need it', 'GPS and water resistance for sports and swimming', 'Screen: AMOLED, always-on if possible'], ['Compatibility: Apple Watch ke liye iPhone, Wear OS aur Samsung Android ke saath behtar', 'Battery: 1-2 din (smart) ya hafta+ (fitness band)', 'Health sensors: heart rate, SpO2, neend; ECG sirf zaroorat ho to', 'Sport aur swimming ke liye GPS aur water resistance', 'Screen: AMOLED, mumkin ho to always-on']),
  tablet: GUIDE_STEPS(['Use: study and reading need a good screen; drawing needs a stylus; work needs a keyboard option', 'Screen size: 10-11 inches suits most people', 'Storage: 128 GB or more (it rarely has a card slot)', 'Battery: 8+ hours of real use', 'Software updates and app support matter more than raw specs'], ['Istemal: parhai aur reading ke liye acha screen; drawing ke liye stylus; kaam ke liye keyboard', 'Screen ka size: aksar logon ke liye 10-11 inch', 'Storage: 128 GB ya zyada (card slot kam hota hai)', 'Battery: 8+ ghantay asli istemal', 'Raw specs se zyada software updates aur apps ka support ahem hai']),
  gaming: GUIDE_STEPS(['Decide the platform first: PC, console or mobile', 'PC: a dedicated GPU matters most, then 16 GB RAM and an SSD', 'Screen: 120-144 Hz for fast games', 'Cooling: good cooling keeps performance steady', 'Games library and online subscription costs add up, so budget for them'], ['Pehle platform chunein: PC, console ya mobile', 'PC: sab se zaroori dedicated GPU, phir 16 GB RAM aur SSD', 'Screen: tez games ke liye 120-144 Hz', 'Cooling: acha cooling performance sthir rakhta hai', 'Games aur online subscription ka kharcha alag hota hai, us ka budget rakhein']),
};

// ───────────────────────── lookups ─────────────────────────
const has = (norm, key) => new RegExp(`(^|[^a-z0-9])${key.replace(/[-.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}($|[^a-z0-9])`).test(norm);
const ASK = /\b(what is|what's|whats|what are|what does|meaning|mean|define|definition|explain|full form|stands for|kya hai|kya hota hai|kya hoti hai|kya hain|kya hota|matlab|kise kehte|ka matlab|samjhao|samjha|batao|tell me about)\b/;
const DIFF_WORDS = /\b(vs|versus|difference|differences|farq|compare|comparison|better|behtar|or|ya|aur|and|between)\b/;
const GUIDE_WORDS = /(what to (look|check)|looking for|buying guide|buy guide|tips|kya dekhna|kya dekhen|kya check|kharidte waqt|kharidne se pehle|kaise chunen|kaise chune|how to choose|how to pick|choose a|what should i look)/;

export function knowledgeAnswer(norm, lang, tokens = [], { allowBare = true } = {}) {
  const T = (en, ur) => (lang === 'ur' ? ur : en);
  // 1) difference between two terms
  if (DIFF_WORDS.test(norm)) {
    for (const d of DIFFS) {
      if (d.a.some((k) => has(norm, k)) && d.b.some((k) => has(norm, k))) return { intent: 'diff', reply: `**${d.title}**\n${T(d.en, d.ur)}` };
    }
  }
  // 2) buying guide
  if (GUIDE_WORDS.test(norm)) {
    const kind = ['phone', 'laptop', 'headphone', 'watch', 'tablet', 'gaming'].find((k) => tokens.includes(k));
    if (kind) {
      const g = GUIDES[kind], name = { phone: 'phone', laptop: 'laptop', headphone: 'headphones / earbuds', watch: 'smartwatch', tablet: 'tablet', gaming: 'gaming device' }[kind];
      return { intent: 'guide', reply: `**${T(`What to check when buying a ${name}`, `${name} khareedte waqt kya dekhein`)}**\n${(lang === 'ur' ? g.ur : g.en).map((x) => `• ${x}`).join('\n')}` };
    }
  }
  // 3) glossary: "what is X" / "X kya hai" (or the bare term)
  const asking = ASK.test(norm) || (allowBare && norm.split(' ').length <= 3);
  if (asking) {
    let best = null;
    for (const e of GLOSSARY) for (const k of e.keys) if (has(norm, k) && (!best || k.length > best.k.length)) best = { e, k };
    if (best) return { intent: 'glossary', reply: `**${best.e.title}**\n${T(best.e.en, best.e.ur)}` };
  }
  return null;
}

// ───────────────────────── calculators ─────────────────────────
const num = (s) => parseFloat(String(s).replace(/,/g, ''));
const fmt = (n) => (Number.isInteger(n) ? n.toLocaleString('en-US') : (+n.toFixed(2)).toLocaleString('en-US', { maximumFractionDigits: 2 }));

const UNITS = {
  length: { km: 1000, kilometer: 1000, kilometers: 1000, kilometre: 1000, kilometres: 1000, m: 1, meter: 1, meters: 1, metre: 1, metres: 1, cm: 0.01, mm: 0.001, mile: 1609.344, miles: 1609.344, mi: 1609.344, ft: 0.3048, feet: 0.3048, foot: 0.3048, inch: 0.0254, inches: 0.0254, in: 0.0254, yard: 0.9144, yards: 0.9144 },
  mass: { kg: 1, kilogram: 1, kilograms: 1, g: 0.001, gram: 0.001, grams: 0.001, lb: 0.45359237, lbs: 0.45359237, pound: 0.45359237, pounds: 0.45359237, oz: 0.0283495, ounce: 0.0283495, ounces: 0.0283495 },
  data: { kb: 1 / 1024 / 1024, mb: 1 / 1024, gb: 1, tb: 1024, pb: 1024 * 1024 },
  volume: { l: 1, litre: 1, litres: 1, liter: 1, liters: 1, ml: 0.001, gallon: 3.78541, gallons: 3.78541, gal: 3.78541 },
  temp: { c: 1, celsius: 1, f: 1, fahrenheit: 1 },
};
const unitType = (u) => Object.keys(UNITS).find((t) => u in UNITS[t]);

function convertUnit(value, from, to) {
  const t = unitType(from);
  if (!t || t !== unitType(to)) return null;
  if (t === 'temp') {
    const f = from.startsWith('c') ? 'c' : 'f', g = to.startsWith('c') ? 'c' : 'f';
    if (f === g) return value;
    return f === 'c' ? value * 9 / 5 + 32 : (value - 32) * 5 / 9;
  }
  return value * UNITS[t][from] / UNITS[t][to];
}

/** maths helpers that are not plain arithmetic. Returns { intent, reply } or null */
export function calculatorAnswer(norm, lang) {
  const T = (en, ur) => (lang === 'ur' ? ur : en);
  let m;
  // discount: "20% discount on 5000", "5000 pe 20 percent off"
  if ((m = norm.match(/(\d+(?:\.\d+)?)\s*(?:%|percent|percentage|fisad)\s*(?:discount|off|chhoot|chut|sale)?\s*(?:on|pe|par|per|of|ka|ki|ke upar)?\s*(?:rs\.?|pkr|\$|usd)?\s*(\d[\d,]*(?:\.\d+)?)/)) && /(discount|off|chhoot|chut|sale)/.test(norm)) {
    const p = num(m[1]), price = num(m[2]), saved = price * p / 100;
    return { intent: 'discount', reply: T(`**${fmt(price)} with ${p}% off = ${fmt(price - saved)}** (you save ${fmt(saved)}).`, `**${fmt(price)} par ${p}% discount = ${fmt(price - saved)}** (aap ki bachat ${fmt(saved)}).`) };
  }
  if ((m = norm.match(/(\d[\d,]*(?:\.\d+)?)\s*(?:rs\.?|pkr|\$|usd)?\s*(?:pe|par|on|ka|ki|ke upar|mein se)?\s*(\d+(?:\.\d+)?)\s*(?:%|percent|percentage|fisad)\s*(?:discount|off|chhoot|chut|sale)/))) {
    const price = num(m[1]), p = num(m[2]), saved = price * p / 100;
    return { intent: 'discount', reply: T(`**${fmt(price)} with ${p}% off = ${fmt(price - saved)}** (you save ${fmt(saved)}).`, `**${fmt(price)} par ${p}% discount = ${fmt(price - saved)}** (aap ki bachat ${fmt(saved)}).`) };
  }
  // percentage of: "15% of 2400", "2400 ka 15 percent"
  if ((m = norm.match(/(\d+(?:\.\d+)?)\s*(?:%|percent|percentage|fisad)\s*(?:of|ka|ki)\s*(\d[\d,]*(?:\.\d+)?)/)))
    return { intent: 'percent', reply: `**${m[1]}% ${T('of', 'ka')} ${fmt(num(m[2]))} = ${fmt(num(m[1]) * num(m[2]) / 100)}**` };
  if ((m = norm.match(/(\d[\d,]*(?:\.\d+)?)\s*(?:ka|ki|ke)\s*(\d+(?:\.\d+)?)\s*(?:%|percent|percentage|fisad)/)))
    return { intent: 'percent', reply: `**${m[2]}% ka ${fmt(num(m[1]))} = ${fmt(num(m[2]) * num(m[1]) / 100)}**` };
  // square root
  if ((m = norm.match(/(?:square root|sqrt|jazr)\s*(?:of|ka)?\s*(\d+(?:\.\d+)?)/))) return { intent: 'math', reply: `**√${m[1]} = ${fmt(Math.sqrt(num(m[1])))}**` };
  // unit conversion: "5 km to miles", "100 f to c", "2 gb to mb"
  if ((m = norm.match(/(-?\d+(?:\.\d+)?)\s*(?:°\s*)?([a-z]+)\s*(?:to|in|into|ko|mein|me|se|=)\s*([a-z]+)/))) {
    const v = num(m[1]), from = m[2], to = m[3], r = convertUnit(v, from, to);
    if (r !== null) return { intent: 'units', reply: `**${fmt(v)} ${from} ≈ ${fmt(r)} ${to}**` };
  }
  return null;
}
