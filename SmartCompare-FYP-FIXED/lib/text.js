// Text utilities shared by search, live matching and the NLP chatbot
export function normalize(s) {
  return String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s.$₨%+#-]/gu, ' ').replace(/\s+/g, ' ').trim();
}

export function lev(a, b, max = 3) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** tokens equal, or close enough for typos (only for words of 5+ chars) */
export function fuzzyEq(a, b) {
  if (a === b) return true;
  const L = Math.min(a.length, b.length);
  if (L < 5) return false;
  return lev(a, b, L >= 8 ? 2 : 1) <= (L >= 8 ? 2 : 1);
}

export const words = (s) => normalize(s).split(' ').filter(Boolean);

const NOISE = new Set(['the', 'a', 'an', 'and', 'or', 'with', 'for', 'of', 'in', 'on', 'by', 'to', 'new', 'brand', 'original', 'official', 'free', 'shipping', 'sale', 'buy', 'online']);
export const keyWords = (s) => words(s).filter((w) => !NOISE.has(w) && w.length > 1);

/** token overlap similarity 0..1 (fuzzy) */
export function similarity(a, b) {
  const A = [...new Set(keyWords(a))], B = [...new Set(keyWords(b))];
  if (!A.length || !B.length) return 0;
  let hit = 0;
  for (const x of A) if (B.some((y) => fuzzyEq(x, y))) hit++;
  return hit / (A.length + B.length - hit);
}

/** shortened search query from a long marketplace title */
export function cleanTitle(title, maxWords = 7) {
  const t = String(title || '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').split(/[|,–—:]| - /)[0];
  return words(t).filter((w) => !NOISE.has(w)).slice(0, maxWords).join(' ');
}

/** Are two marketplace titles about the same product? (containment + model-number agreement; tolerant of "Wireless/Black/..." noise) */
export function sameProduct(a, b) {
  const A = [...new Set(keyWords(a))], B = [...new Set(keyWords(b))];
  if (!A.length || !B.length) return false;
  const hit = (x, list) => list.some((y) => fuzzyEq(x, y));
  const inter = A.filter((x) => hit(x, B)).length;
  const hasNum = (w) => /\d/.test(w);
  const ma = A.filter(hasNum), mb = B.filter(hasNum);
  if (ma.length && mb.length && !ma.some((x) => hit(x, mb))) return false;     // different model numbers
  return inter >= 2 && inter / Math.min(A.length, B.length) >= 0.7 && inter / (A.length + B.length - inter) >= 0.3;
}
