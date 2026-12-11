/**
 * System exporter core (CLAUDE.md sections 14 and 16): merge tool outputs into one design
 * system, fill gaps with the 1press defaults (section 30) and write the master prompt.
 */
import type {
  ColorTokens,
  IconTokens,
  LogoTokens,
  SpaceTokens,
  ToolTokens,
  TypeTokens,
} from './types';
import { RAMP_STEPS } from './types';

export type SystemSection = 'color' | 'type' | 'space' | 'icons' | 'logo';
export const SYSTEM_SECTIONS: SystemSection[] = ['color', 'type', 'space', 'icons', 'logo'];

/** A system with every required section present. Icons and logo stay optional. */
export interface CompleteSystem {
  name: string;
  color: ColorTokens;
  type: TypeTokens;
  space: SpaceTokens;
  icons?: IconTokens;
  logo?: LogoTokens;
}

export const DEFAULT_SYSTEM_NAME = 'My design system';
export const ONEPRESS_URL = 'https://1press.com';

/** The 1press system from section 30, used to fill any section a tool did not provide. */
export const DEFAULT_SYSTEM: Required<Omit<ToolTokens, 'logo' | 'icons'>> = {
  name: '1press',
  color: {
    brand: '#5b45e0',
    ramps: {
      brand: {
        '50': '#f4f2ff',
        '100': '#ebe7ff',
        '200': '#d8d0ff',
        '300': '#bcaeff',
        '400': '#9d88fb',
        '500': '#7c66f0',
        '600': '#5b45e0',
        '700': '#4a35c2',
        '800': '#3c2b9c',
        '900': '#2f2477',
        '950': '#1c1550',
      },
      neutral: {
        '50': '#f3f2fa',
        '100': '#e9e8f4',
        '200': '#e3e1f0',
        '300': '#c9c7dc',
        '400': '#a9a7c4',
        '500': '#807e9e',
        '600': '#5d5b7a',
        '700': '#45435f',
        '800': '#2c2a4a',
        '900': '#1c1b3a',
        '950': '#14132a',
      },
      success: {
        '50': '#e9f7f0',
        '100': '#cdeedd',
        '200': '#9fdcbf',
        '300': '#6fd3a7',
        '400': '#3fc28a',
        '500': '#27a571',
        '600': '#1f8a5b',
        '700': '#1a6f4a',
        '800': '#16573b',
        '900': '#11412d',
        '950': '#0a2a1d',
      },
      warning: {
        '50': '#fdf6e9',
        '100': '#faeac9',
        '200': '#f4d697',
        '300': '#ecc06a',
        '400': '#e0a84a',
        '500': '#cc8f2e',
        '600': '#b7791f',
        '700': '#94601a',
        '800': '#744b17',
        '900': '#573813',
        '950': '#3a240b',
      },
      danger: {
        '50': '#fdeeed',
        '100': '#fbd9d6',
        '200': '#f6b3ad',
        '300': '#f28d85',
        '400': '#ef6b62',
        '500': '#db5148',
        '600': '#c2413a',
        '700': '#a0342f',
        '800': '#7f2a26',
        '900': '#5f201d',
        '950': '#3f1412',
      },
    },
    light: {
      canvas: '#f3f2fa',
      surface: '#ffffff',
      ink: '#1c1b3a',
      muted: '#5d5b7a',
      line: '#e3e1f0',
      accent: '#5b45e0',
      accentSoft: '#ebe7ff',
      onAccent: '#ffffff',
      success: '#1f8a5b',
      warning: '#b7791f',
      danger: '#c2413a',
    },
    dark: {
      canvas: '#14132a',
      surface: '#1d1c38',
      ink: '#eeedf9',
      muted: '#a9a7c4',
      line: '#2c2a4a',
      accent: '#8f7dff',
      accentSoft: '#2b2560',
      onAccent: '#14132a',
      success: '#3fc28a',
      warning: '#e0a84a',
      danger: '#ef6b62',
    },
  },
  type: {
    headFamily: 'Fraunces',
    bodyFamily: 'Bricolage Grotesque',
    monoFamily: 'JetBrains Mono',
    headWeight: 500,
    bodyWeight: 400,
    strongWeight: 600,
    base: 16,
    ratio: 1.4,
    steps: [
      { name: 'text-1', size: 14, lineHeight: 1.5, use: 'caption' },
      { name: 'text-2', size: 16, lineHeight: 1.6, use: 'body' },
      { name: 'text-3', size: 20, lineHeight: 1.4, use: 'lead' },
      { name: 'text-4', size: 28, lineHeight: 1.2, use: 'h3' },
      { name: 'text-5', size: 40, lineHeight: 1.1, use: 'h2' },
      { name: 'text-6', size: 56, lineHeight: 1.1, use: 'h1' },
    ],
  },
  space: {
    grid: 4,
    space: {
      'space-1': 4,
      'space-2': 8,
      'space-3': 12,
      'space-4': 16,
      'space-5': 20,
      'space-6': 24,
      'space-8': 32,
      'space-10': 40,
      'space-12': 48,
      'space-16': 64,
    },
    radius: { control: 10, card: 16, pill: 999 },
    shadow: {
      float: '0 2px 6px rgba(28, 27, 58, 0.06), 0 8px 24px rgba(28, 27, 58, 0.08)',
    },
    motion: {
      durations: { fast: 150, base: 200, slow: 250 },
      easing: { out: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    },
  },
};

/** Merge tool outputs. Later parts replace earlier ones section by section; name from the last part that has one. */
export function mergeTokens(...parts: ToolTokens[]): ToolTokens {
  const out: ToolTokens = {};
  for (const part of parts) {
    if (part.name !== undefined && part.name.trim() !== '') out.name = part.name;
    if (part.color) out.color = part.color;
    if (part.type) out.type = part.type;
    if (part.space) out.space = part.space;
    if (part.icons) out.icons = part.icons;
    if (part.logo) out.logo = part.logo;
  }
  return out;
}

/** Fill missing color, type and space with the 1press defaults. Provided sections are kept as is. */
export function completeSystem(tokens: ToolTokens): CompleteSystem {
  const out: CompleteSystem = {
    name: tokens.name?.trim() ? tokens.name : DEFAULT_SYSTEM_NAME,
    color: tokens.color ?? DEFAULT_SYSTEM.color,
    type: tokens.type ?? DEFAULT_SYSTEM.type,
    space: tokens.space ?? DEFAULT_SYSTEM.space,
  };
  if (tokens.icons) out.icons = tokens.icons;
  if (tokens.logo) out.logo = tokens.logo;
  return out;
}

export interface SectionCoverage {
  section: SystemSection;
  /** tool: provided by a tool; default: filled from the 1press defaults; none: left out. */
  source: 'tool' | 'default' | 'none';
}

/** Which sections came from tools and which will be filled by defaults. */
export function systemCoverage(tokens: ToolTokens): SectionCoverage[] {
  return SYSTEM_SECTIONS.map((section) => {
    if (tokens[section]) return { section, source: 'tool' };
    return { section, source: section === 'icons' || section === 'logo' ? 'none' : 'default' };
  });
}

export interface CreditOptions {
  name?: string;
  creditName?: string;
  creditUrl?: string;
}

/** Strip line breaks and control characters so a value stays on one line. */
export function oneLine(s: string): string {
  // eslint-disable-next-line no-control-regex
  const control = /[\u0000-\u001f\u007f\u2028\u2029]+/g;
  return s.replace(control, ' ').replace(/\s+/g, ' ').trim();
}

/** Only absolute http(s) URLs are accepted; anything else falls back to 1press.com. */
export function safeCreditUrl(url: string | undefined): string {
  if (!url) return ONEPRESS_URL;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return ONEPRESS_URL;
    return oneLine(u.toString());
  } catch {
    return ONEPRESS_URL;
  }
}

/** The single credit line every export carries (section 24, pull loop). */
export function creditLine(opts: CreditOptions = {}): string {
  const name = oneLine(opts.name ?? '') || DEFAULT_SYSTEM_NAME;
  const by = opts.creditName ? oneLine(opts.creditName) : '';
  const url = safeCreditUrl(opts.creditUrl);
  const home = /^https?:\/\/([a-z0-9-]+\.)*1press\.com(\/|$)/i.test(url)
    ? ''
    : ` (${ONEPRESS_URL})`;
  return `${name} design system${by ? ` by ${by}` : ''}, pulled from 1press: ${url}${home}`;
}

function px(n: number): string {
  return `${Math.round(n * 100) / 100}px`;
}

function list(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1] ?? ''}`;
}

function themeLine(label: string, t: ColorTokens['light']): string {
  return (
    `Colors, ${label} theme: canvas ${t.canvas}, surface ${t.surface}, text ${t.ink}, muted text ${t.muted}, ` +
    `lines ${t.line}, accent ${t.accent} (primary actions and links only), accent soft ${t.accentSoft} ` +
    `(selected and highlighted states), text on accent ${t.onAccent}, success ${t.success}, ` +
    `warning ${t.warning}, danger ${t.danger}.`
  );
}

export interface SystemPromptOptions {
  /** Credit line appended at the end. Defaults to creditLine() for the system name. */
  credit?: string;
}

/** The master prompt: one plain-language instruction block for any AI builder. */
export function systemPrompt(tokens: ToolTokens, opts: SystemPromptOptions = {}): string {
  const s = completeSystem(tokens);
  const name = oneLine(s.name);
  const { color, type, space } = s;
  const lines: string[] = [];

  lines.push(`Use the "${name}" design system for every screen you build or change.`);
  lines.push('');
  lines.push(themeLine('light', color.light));
  lines.push(themeLine('dark', color.dark));
  lines.push(
    `Brand ramp (tints and shades of the accent, use sparingly): ${RAMP_STEPS.map(
      (step) => `${step} ${color.ramps.brand[step]}`,
    ).join(', ')}.`,
  );
  lines.push('');

  const head = oneLine(type.headFamily);
  const body = oneLine(type.bodyFamily);
  const mono = oneLine(type.monoFamily);
  lines.push(
    `Type: headlines in ${head} at weight ${type.headWeight}; body in ${body} at weight ${type.bodyWeight}, ` +
      `${type.strongWeight} for emphasis; code in ${mono}.`,
  );
  lines.push(
    `Type sizes: ${list(
      type.steps.map((st) => `${px(st.size)} ${oneLine(st.use)} (line height ${st.lineHeight})`),
    )}.`,
  );
  lines.push('');

  const spaceValues = Object.values(space.space).map((v) => px(v));
  lines.push(`Spacing: a ${space.grid}px grid; spacing steps ${list(spaceValues)}.`);
  const radius = Object.entries(space.radius).map(([k, v]) => `${oneLine(k)} ${px(v)}`);
  if (radius.length) lines.push(`Radius: ${list(radius)}.`);
  const shadows = Object.entries(space.shadow).map(([k, v]) => `${oneLine(k)} ${oneLine(v)}`);
  if (shadows.length) lines.push(`Shadows, only on floating elements: ${shadows.join('; ')}.`);
  const durations = Object.entries(space.motion.durations).map(([k, v]) => `${oneLine(k)} ${v}ms`);
  const easing = Object.entries(space.motion.easing).map(([k, v]) => `${oneLine(k)} ${oneLine(v)}`);
  lines.push(
    `Motion: durations ${list(durations)}; easing ${list(easing)}. One purposeful animation per moment; ` +
      'respect prefers-reduced-motion.',
  );

  if (s.icons) {
    const chosen = s.icons.icons.length
      ? ` Use these icons: ${s.icons.icons.map(oneLine).join(', ')}.`
      : '';
    lines.push(
      `Icons: ${s.icons.set} at ${px(s.icons.size)}${s.icons.stroke > 0 ? ` with stroke ${s.icons.stroke}` : ''}, one set everywhere.${chosen}`,
    );
  } else {
    lines.push('Icons: one icon set at one size and one stroke width everywhere.');
  }
  if (s.logo) {
    lines.push(
      `Logo: use the ${oneLine(s.logo.name)} mark as provided, monochrome, never redrawn.`,
    );
  }
  lines.push('');

  lines.push('Rules:');
  lines.push('- One primary action per screen; clear hierarchy through size and contrast.');
  lines.push(`- About 4 type sizes and 2 weights per screen; 1 accent color.`);
  lines.push(`- Every spacing value on the ${space.grid}px grid.`);
  lines.push(
    '- Text contrast of at least 4.5:1; touch targets at least 44px; visible focus rings in the accent.',
  );
  lines.push(
    '- No emoji icons, no decorative gradients, no hype copy. Use real content and plain words.',
  );
  lines.push('');
  lines.push(oneLine(opts.credit ?? creditLine({ name })));
  return lines.join('\n');
}
