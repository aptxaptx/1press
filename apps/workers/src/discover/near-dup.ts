import sharp from 'sharp';

/**
 * Near-duplicate pages (P4-02): two URLs that render the same page (locale mirrors, campaign
 * aliases, trailing paths). Duplicate when the first screens look the same (difference hash)
 * and the page text mostly overlaps, so look-alike pages with different copy (sign in versus
 * sign up) are kept (D-engine-15).
 */

/** 64-bit difference hash of an image as a 16-char hex string. */
export async function dHash(image: Buffer): Promise<string> {
  const px = await sharp(image).greyscale().resize(9, 8, { fit: 'fill' }).raw().toBuffer();
  let bits = 0n;
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++)
      bits = (bits << 1n) | (px[y * 9 + x]! > px[y * 9 + x + 1]! ? 1n : 0n);
  return bits.toString(16).padStart(16, '0');
}

export function hamming(a: string, b: string): number {
  let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}

const words = (t: string) => new Set(t.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);

/** Jaccard overlap of the word sets of two texts (1 when both are empty). */
export function textOverlap(a: string, b: string): number {
  const A = words(a);
  const B = words(b);
  if (!A.size && !B.size) return 1;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}

export interface PageFingerprint {
  hash: string;
  text: string;
}

export const NEAR_DUP = { maxHamming: 4, minOverlap: 0.9 };

export function isNearDuplicate(a: PageFingerprint, b: PageFingerprint): boolean {
  return (
    hamming(a.hash, b.hash) <= NEAR_DUP.maxHamming &&
    textOverlap(a.text, b.text) >= NEAR_DUP.minOverlap
  );
}
