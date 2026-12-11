/**
 * Colors for the screens.colors column: the top 6 palette colors by share, as lowercase hex.
 * Used by color search (section 11).
 */
import type { PageSample } from '@1press/taste';
import type { DesignSystem } from '../types';
import { extractDesignSystem } from './design-system';

export const SCREEN_COLOR_COUNT = 6;

const isSample = (x: DesignSystem | PageSample): x is PageSample => 'elements' in x;

export function screenColors(
  input: DesignSystem | PageSample,
  count = SCREEN_COLOR_COUNT,
): string[] {
  const ds = isSample(input) ? extractDesignSystem([input]) : input;
  // Role colors first (they define the screen even at small share), then by share.
  const roleRank = (r: string): number =>
    ['background', 'text', 'accent', 'surface', 'muted'].includes(r) ? 0 : 1;
  const out: string[] = [];
  for (const p of [...ds.palette].sort(
    (a, b) =>
      roleRank(a.role) - roleRank(b.role) || b.share - a.share || a.hex.localeCompare(b.hex),
  )) {
    if (!out.includes(p.hex)) out.push(p.hex);
    if (out.length >= count) break;
  }
  return out;
}
