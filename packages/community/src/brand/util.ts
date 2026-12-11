/** Small deterministic helpers shared by the brand generators. */

/** FNV-1a 32-bit hash of a string. Stable across runtimes. */
export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Mulberry32 pseudo random generator seeded with a 32-bit integer. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Round to the nearest multiple of `step` (default 4px grid), never below `min`. */
export function toGrid(value: number, step = 4, min = step): number {
  return Math.max(min, Math.round(value / step) * step);
}

/** Pick an element by index modulo the list length. The list must not be empty. */
export function pickAt<T>(list: readonly T[], index: number): T {
  const item = list[((index % list.length) + list.length) % list.length];
  if (item === undefined) throw new Error('pickAt: empty list');
  return item;
}
