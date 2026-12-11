import pixelmatch from 'pixelmatch';
import sharp from 'sharp';
import type { DesignSystem } from '../types';

/**
 * Recrawl and redesign watch (section 21 step 7): visual diffs between captures and a design
 * system diff decide whether an app redesigned.
 */

export const DIFF_WIDTH = 720;
/** Share of changed pixels on a view (first screen) that counts as a visual change. */
export const VISUAL_CHANGE = 0.3;

async function normalize(img: Buffer, height: number): Promise<Buffer> {
  return sharp(img)
    .resize({ width: DIFF_WIDTH, height, fit: 'cover', position: 'top' })
    .ensureAlpha()
    .raw()
    .toBuffer();
}

/** Changed-pixel ratio (0..1) between two images, compared at a fixed width from the top. */
export async function visualDiff(
  a: Buffer,
  b: Buffer,
  /** maxHeight: compare only this many px from the top, at DIFF_WIDTH (450 = a 1440x900 first screen). */
  opts: { threshold?: number; maxHeight?: number } = {},
): Promise<number> {
  const [ma, mb] = await Promise.all([sharp(a).metadata(), sharp(b).metadata()]);
  const ha = Math.round(((ma.height ?? 1) * DIFF_WIDTH) / (ma.width ?? DIFF_WIDTH));
  const hb = Math.round(((mb.height ?? 1) * DIFF_WIDTH) / (mb.width ?? DIFF_WIDTH));
  const height = Math.max(1, Math.min(ha, hb, opts.maxHeight ?? 2400));
  const [ra, rb] = await Promise.all([normalize(a, height), normalize(b, height)]);
  const changed = pixelmatch(ra, rb, undefined, DIFF_WIDTH, height, {
    threshold: opts.threshold ?? 0.15,
  });
  // A big change in page length is itself a layout change.
  const lengthChange = opts.maxHeight ? 0 : Math.abs(ha - hb) / Math.max(ha, hb);
  return Math.min(1, changed / (DIFF_WIDTH * height) + lengthChange * 0.5);
}

export interface SystemDiff {
  fontsChanged: string[];
  accentChanged: { from: string | null; to: string | null } | null;
  backgroundChanged: { from: string | null; to: string | null } | null;
  typeScaleChanged: boolean;
  radiusChanged: boolean;
  score: number;
}

const role = (ds: DesignSystem, r: string) => ds.palette.find((p) => p.role === r)?.hex ?? null;
const hexDist = (a: string | null, b: string | null): number => {
  if (!a || !b) return a === b ? 0 : 1;
  const n = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [n(a), n(b)];
  return Math.sqrt(x.reduce((s, v, i) => s + (v - y[i]!) ** 2, 0)) / 441.7;
};

export function diffSystems(before: DesignSystem, after: DesignSystem): SystemDiff {
  const fa = new Set(before.fonts.map((f) => f.family.toLowerCase()));
  const fb = new Set(after.fonts.map((f) => f.family.toLowerCase()));
  const fontsChanged = [...fb].filter((f) => !fa.has(f)).concat([...fa].filter((f) => !fb.has(f)));
  const accent = [role(before, 'accent'), role(after, 'accent')] as const;
  const bg = [role(before, 'background'), role(after, 'background')] as const;
  const accentChanged =
    hexDist(accent[0], accent[1]) > 0.12 ? { from: accent[0], to: accent[1] } : null;
  const backgroundChanged = hexDist(bg[0], bg[1]) > 0.08 ? { from: bg[0], to: bg[1] } : null;
  const top = (ds: DesignSystem) =>
    [...ds.typeScale]
      .sort((x, y) => y.count - x.count)
      .slice(0, 4)
      .map((t) => Math.round(t.size))
      .sort((x, y) => x - y)
      .join(',');
  const typeScaleChanged = top(before) !== top(after);
  const radiusChanged = (before.radius[0] ?? 0) !== (after.radius[0] ?? 0);
  const score =
    (fontsChanged.length ? 0.35 : 0) +
    (accentChanged ? 0.25 : 0) +
    (backgroundChanged ? 0.2 : 0) +
    (typeScaleChanged ? 0.1 : 0) +
    (radiusChanged ? 0.1 : 0);
  return { fontsChanged, accentChanged, backgroundChanged, typeScaleChanged, radiusChanged, score };
}

export interface RedesignVerdict {
  redesign: boolean;
  visual: number;
  system: SystemDiff;
  summary: string;
}

/**
 * A redesign needs a large visual change on the home view plus a design system change, so
 * copy and hero-image swaps alone do not trigger Redesign watch.
 */
export function judgeRedesign(
  appName: string,
  visual: number,
  system: SystemDiff,
): RedesignVerdict {
  const redesign = (visual >= VISUAL_CHANGE && system.score >= 0.25) || system.score >= 0.6;
  const parts: string[] = [];
  if (system.fontsChanged.length) parts.push(`type changed (${system.fontsChanged.join(', ')})`);
  if (system.accentChanged)
    parts.push(
      `accent moved from ${system.accentChanged.from ?? 'none'} to ${system.accentChanged.to ?? 'none'}`,
    );
  if (system.backgroundChanged)
    parts.push(
      `background moved from ${system.backgroundChanged.from ?? 'none'} to ${system.backgroundChanged.to ?? 'none'}`,
    );
  if (system.typeScaleChanged) parts.push('new type scale');
  if (system.radiusChanged) parts.push('new corner radius');
  const summary = redesign
    ? `${appName} redesigned: ${parts.join('; ') || 'layout changed'}. ${Math.round(visual * 100)}% of the first screen changed.`
    : `${appName}: ${Math.round(visual * 100)}% visual change, no redesign.`;
  return { redesign, visual, system, summary };
}

/** Recrawl cadence: weekly for top apps, monthly for the rest (section 21). */
export function recrawlDue(lastCaptured: Date, isTop: boolean, now = new Date()): boolean {
  const days = (now.getTime() - lastCaptured.getTime()) / 86_400_000;
  return days >= (isTop ? 7 : 30);
}
