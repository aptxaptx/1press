import type { NormalizedItem, ProviderPolicy } from './types.ts';

/** Rank by taste/quality, freshness proxy (caller may pass ageDays), and provider trust. */
export function rankScore(
  item: NormalizedItem,
  policy: ProviderPolicy,
  ageDays = 0,
): number {
  const freshness = Math.max(0, 1 - ageDays / 365);
  return item.qualityScore * 0.5 + policy.trustScore * 0.3 + freshness * 0.2;
}

export function dedupeKey(item: NormalizedItem): string {
  if (item.perceptualHash) return `h:${item.perceptualHash}`;
  try {
    const u = new URL(item.sourceUrl);
    u.hash = '';
    u.search = '';
    return `u:${u.toString().replace(/\/$/, '').toLowerCase()}`;
  } catch {
    return `u:${item.sourceUrl.toLowerCase()}`;
  }
}

export function dedupeItems(items: NormalizedItem[]): NormalizedItem[] {
  const seen = new Set<string>();
  const out: NormalizedItem[] = [];
  for (const item of items) {
    const k = dedupeKey(item);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}
