import type { SpaceTokens } from './types';

export type Grid = 4 | 8;
export type RadiusStyle = 'sharp' | 'soft' | 'round';
export type ShadowStyle = 'none' | 'soft' | 'crisp';
export type MotionStyle = 'calm' | 'snappy';

export interface SpacingOptions {
  grid?: Grid;
  radiusStyle?: RadiusStyle;
  shadowStyle?: ShadowStyle;
  motion?: MotionStyle;
}

export const SPACE_SCALES: Record<Grid, number[]> = {
  4: [4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96],
  8: [8, 16, 24, 32, 40, 48, 64, 80, 96, 128],
};

export const RADIUS_PRESETS: Record<RadiusStyle, { sm: number; md: number; lg: number }> = {
  sharp: { sm: 2, md: 4, lg: 6 },
  soft: { sm: 6, md: 10, lg: 16 },
  round: { sm: 10, md: 16, lg: 24 },
};

/** Shadow ink: a deep neutral at low alpha, so shadows read on any canvas. */
const INK = '20, 19, 42';
const a = (alpha: number): string => `rgba(${INK}, ${alpha})`;

export const SHADOW_PRESETS: Record<ShadowStyle, { sm: string; md: string; lg: string }> = {
  none: { sm: 'none', md: 'none', lg: 'none' },
  soft: {
    sm: `0 1px 2px ${a(0.06)}`,
    md: `0 4px 12px ${a(0.08)}`,
    lg: `0 12px 32px ${a(0.12)}`,
  },
  crisp: {
    sm: `0 0 0 1px ${a(0.06)}, 0 1px 1px ${a(0.08)}`,
    md: `0 0 0 1px ${a(0.06)}, 0 2px 4px ${a(0.1)}`,
    lg: `0 0 0 1px ${a(0.06)}, 0 8px 16px ${a(0.12)}`,
  },
};

export const MOTION_PRESETS: Record<
  MotionStyle,
  { durations: Record<string, number>; easing: Record<string, string> }
> = {
  calm: {
    durations: { fast: 150, base: 200, slow: 250 },
    easing: { out: 'cubic-bezier(0.22, 1, 0.36, 1)', 'in-out': 'cubic-bezier(0.65, 0, 0.35, 1)' },
  },
  snappy: {
    durations: { fast: 100, base: 150, slow: 200 },
    easing: { out: 'cubic-bezier(0.2, 0, 0, 1)', 'in-out': 'cubic-bezier(0.4, 0, 0.2, 1)' },
  },
};

/** True when n sits on the grid (a whole multiple of it). */
export function onGrid(n: number, grid: Grid): boolean {
  return Number.isFinite(n) && n % grid === 0;
}

/** Nearest grid value, never below one grid unit for positive input. */
export function snapToGrid(n: number, grid: Grid): number {
  if (n <= 0) return 0;
  return Math.max(grid, Math.round(n / grid) * grid);
}

export function generateSpacing(opts: SpacingOptions = {}): SpaceTokens {
  const grid = opts.grid ?? 4;
  const radius = RADIUS_PRESETS[opts.radiusStyle ?? 'soft'];
  const motion = MOTION_PRESETS[opts.motion ?? 'calm'];
  const space: Record<string, number> = {};
  SPACE_SCALES[grid].forEach((v, i) => {
    space[`space-${i + 1}`] = v;
  });
  return {
    grid,
    space,
    radius: { ...radius, pill: 999 },
    shadow: { ...SHADOW_PRESETS[opts.shadowStyle ?? 'soft'] },
    motion: { durations: { ...motion.durations }, easing: { ...motion.easing } },
  };
}

export function spacingPrompt(tokens: SpaceTokens): string {
  const list = (r: Record<string, number | string>, unit = ''): string =>
    Object.entries(r)
      .map(([k, v]) => `--${k}: ${v}${typeof v === 'number' ? unit : ''}`)
      .join('; ');
  const shadowLines = Object.entries(tokens.shadow).map(([k, v]) => `- --shadow-${k}: ${v}`);
  return [
    `Use a ${tokens.grid}px spacing grid. Every margin, padding and gap comes from this scale:`,
    list(tokens.space, 'px'),
    `Radius: ${Object.entries(tokens.radius)
      .map(([k, v]) => `--radius-${k}: ${v}px`)
      .join(
        '; ',
      )}. Small radius on tags and inputs, medium on buttons and controls, large on cards; pill only for the one primary action.`,
    `Shadows, only on floating elements (menus, dialogs, toasts):`,
    ...shadowLines,
    `Motion: ${Object.entries(tokens.motion.durations)
      .map(([k, v]) => `--duration-${k}: ${v}ms`)
      .join('; ')}; ${Object.entries(tokens.motion.easing)
      .map(([k, v]) => `--ease-${k}: ${v}`)
      .join(
        '; ',
      )}. Ease-out for things entering, one purposeful animation per moment, and respect prefers-reduced-motion.`,
    `Never use values off the grid.`,
  ].join('\n');
}
