/**
 * OCR text for web screens (screens.ocr_text). On web the DOM is the ground truth, so "OCR" is
 * the visible text the capture recorded, whitespace collapsed and capped. Mobile screens use a
 * vision model later (phase 4).
 */
import type { PageSample } from '@1press/taste';

export const OCR_MAX_CHARS = 20_000;

export function ocrTextFromSample(sample: Pick<PageSample, 'text' | 'elements'>): string {
  let text = (sample.text ?? '').replace(/\s+/g, ' ').trim();
  if (!text) {
    // Fallback: join element texts, skipping exact repeats of a parent's text.
    const seen = new Set<string>();
    const parts: string[] = [];
    for (const e of sample.elements) {
      const t = e.text.replace(/\s+/g, ' ').trim();
      if (t && !seen.has(t)) {
        seen.add(t);
        parts.push(t);
      }
    }
    text = parts.join(' ');
  }
  if (text.length <= OCR_MAX_CHARS) return text;
  const cut = text.slice(0, OCR_MAX_CHARS);
  const sp = cut.lastIndexOf(' ');
  return sp > OCR_MAX_CHARS - 200 ? cut.slice(0, sp) : cut;
}
