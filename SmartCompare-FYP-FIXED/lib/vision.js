// Photo -> product name, using the configured AI provider (Gemini / Claude / OpenAI)
import { vision, visionEnabled as enabled } from './llm.js';
import { HttpError } from './util.js';

export const visionEnabled = enabled;

const SYSTEM = 'You identify consumer products in photos for a price-comparison site. Reply with ONE JSON object only, no prose: {"name": "<brand + model, as specific as visible>", "brand": "", "category": "<phones|laptops|audio|wearables|tablets|gaming|other>", "query": "<best 2-6 word store search query>", "confidence": <0..1>, "description": "<10 words>"}. If no product is visible reply {"name":"","query":"","confidence":0}.';

export async function identifyImage(dataUrl) {
  const m = String(dataUrl || '').match(/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw new HttpError(400, 'Please upload a JPG, PNG or WebP image.');
  if (m[2].length > 5_500_000) throw new HttpError(413, 'Image is too large (max ~4 MB).');
  if (!enabled()) return null;
  const text = await vision({ system: SYSTEM, prompt: 'Which product is this?', mime: m[1], data: m[2], maxTokens: 300 });
  const j = text.match(/\{[\s\S]*\}/);
  if (!j) return { name: '', query: '', confidence: 0 };
  try { return JSON.parse(j[0]); } catch { return { name: '', query: '', confidence: 0 }; }
}
