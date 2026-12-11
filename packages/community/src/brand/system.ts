/**
 * Assemble a full design system from the brand parts. The output is a `DesignSystem` from
 * ../systems (the shared schema), so it validates with `validateSystem` and feeds every exporter.
 */
import type { Brief } from './brief';
import type { Palette, Ramp, Roles } from './palette';
import { RAMP_STEPS, hexToRgb } from './palette';
import type { TypeSystem } from './type';
import type { Voice } from './voice';
import type { ColorRamp, ColorSet, DesignSystem, SystemComponent, SystemTokens } from '../systems';
import { toGrid } from './util';

export interface SpacingScale {
  [key: string]: number;
}

export interface RadiusScale {
  sm: number;
  control: number;
  card: number;
  pill: number;
}

/** Base 4px spacing scale; keys are 4px units, as in tokens.css. */
export const BASE_SPACING: SpacingScale = {
  '1': 4,
  '2': 8,
  '3': 12,
  '4': 16,
  '5': 20,
  '6': 24,
  '8': 32,
  '10': 40,
  '12': 48,
  '16': 64,
  '20': 80,
  '24': 96,
};

export const PILL_RADIUS = 9999;

/** Base radius from the feel: rounder for playful and friendly, tighter for technical and serious. */
export function baseRadius(feel: string[]): RadiusScale {
  const words = new Set(feel.map((w) => w.toLowerCase()));
  const round = ['playful', 'friendly', 'fun', 'soft', 'warm', 'gentle', 'welcoming', 'cozy'];
  const sharp = ['technical', 'serious', 'precise', 'sharp', 'professional', 'minimal', 'bold'];
  const r = round.filter((w) => words.has(w)).length - sharp.filter((w) => words.has(w)).length;
  const control = r > 0 ? 12 : r < 0 ? 6 : 8;
  return {
    sm: Math.max(2, control / 2),
    control,
    card: control * 2 - (r < 0 ? 2 : 0),
    pill: PILL_RADIUS,
  };
}

/** Multiply every spacing value, snapping to the 4px grid and keeping the order. */
export function scaleSpacing(base: SpacingScale, factor: number): SpacingScale {
  const out: SpacingScale = {};
  let prev = 0;
  for (const [k, v] of Object.entries(base)) {
    let next = toGrid(v * factor);
    if (next < prev) next = prev;
    out[k] = next;
    prev = next;
  }
  return out;
}

/** Multiply radii (pill stays a pill), rounding to whole pixels. */
export function scaleRadius(base: RadiusScale, factor: number): RadiusScale {
  return {
    sm: Math.round(base.sm * factor),
    control: Math.round(base.control * factor),
    card: Math.round(base.card * factor),
    pill: PILL_RADIUS,
  };
}

function rampRecord(r: Ramp): ColorRamp {
  const out: ColorRamp = {};
  for (const step of RAMP_STEPS) out[String(step)] = r[step];
  return out;
}

function colorSet(roles: Roles): ColorSet {
  return {
    canvas: roles.canvas,
    surface: roles.surface,
    ink: roles.ink,
    muted: roles.muted,
    line: roles.line,
    accent: roles.accent,
    'accent-soft': roles.accentSoft,
    'on-accent': roles.onAccent,
    success: roles.success,
    warning: roles.warning,
    danger: roles.danger,
  };
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${alpha})`;
}

function stack(primary: string, fallback: string): string[] {
  const rest = fallback
    .split(',')
    .map((f) => f.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean);
  return [primary, ...rest.filter((f) => f !== primary)];
}

export function slugify(name: string): string {
  const s = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return s || 'brand';
}

export function buildTokens(
  palette: Palette,
  type: TypeSystem,
  spacing: SpacingScale,
  radius: RadiusScale,
): SystemTokens {
  const shadowInk = palette.neutral.light[950];
  const scale: SystemTokens['type']['scale'] = {};
  for (const step of type.scale) {
    scale[step.name] = {
      size: step.size,
      lineHeight: step.lineHeight,
      weight: step.weight,
      font: step.family,
    };
  }
  return {
    color: {
      light: colorSet(palette.roles.light),
      dark: colorSet(palette.roles.dark),
      ramps: {
        light: {
          brand: rampRecord(palette.brand.light),
          neutral: rampRecord(palette.neutral.light),
        },
        dark: { brand: rampRecord(palette.brand.dark), neutral: rampRecord(palette.neutral.dark) },
      },
    },
    type: {
      fonts: {
        heading: {
          stack: stack(type.pairing.heading, type.pairing.headingFallback),
          weight: type.pairing.headingWeight,
        },
        body: {
          stack: stack(type.pairing.body, type.pairing.bodyFallback),
          weight: type.pairing.bodyWeight,
        },
        mono: { stack: [type.pairing.mono, 'ui-monospace', 'monospace'], weight: 400 },
      },
      scale,
    },
    spacing: { base: 4, scale: { ...spacing } },
    radius: { sm: radius.sm, control: radius.control, card: radius.card, pill: radius.pill },
    shadow: {
      sm: `0 1px 2px ${rgba(shadowInk, 0.06)}`,
      float: `0 4px 16px ${rgba(shadowInk, 0.08)}, 0 1px 2px ${rgba(shadowInk, 0.06)}`,
    },
    motion: {
      duration: { fast: 150, base: 200, slow: 250 },
      easing: { out: 'cubic-bezier(0.2, 0, 0, 1)' },
    },
  };
}

/** The eight core components with the tokens each one uses. */
export function buildComponents(radius: RadiusScale): SystemComponent[] {
  return [
    {
      name: 'Button',
      description: `Primary is an accent pill with on-accent text; secondary has a line border and ${radius.control}px radius. 44px tall.`,
      variants: ['primary', 'secondary', 'ghost'],
    },
    {
      name: 'Input',
      description: `44px tall, surface fill, line border, ${radius.control}px radius, accent focus ring.`,
    },
    {
      name: 'Card',
      description: `Surface fill, line border, ${radius.card}px radius; the float shadow only when it floats.`,
    },
    {
      name: 'Nav',
      description:
        'Top bar on canvas: ink links, muted for inactive, one accent pill for the primary action.',
    },
    {
      name: 'Modal',
      description: `Surface dialog, ${radius.card}px radius, float shadow, one primary action.`,
      variants: ['default', 'destructive'],
    },
    {
      name: 'Table',
      description:
        'Line-separated rows on surface, muted headers in the caption size, numbers right-aligned.',
    },
    {
      name: 'Toast',
      description: `Ink on surface with a float shadow and ${radius.control}px radius; success, warning and danger for status.`,
      variants: ['info', 'success', 'warning', 'danger'],
    },
    {
      name: 'Tabs',
      description: 'Muted labels; the selected tab is ink with a 2px accent underline.',
    },
  ];
}

export function buildRules(type: TypeSystem, radius: RadiusScale): string[] {
  const sizes = type.scale.map((s) => `${s.size}`).join(', ');
  return [
    'One primary action per screen, in the accent color.',
    `Use the type scale only (${sizes}px) and two weights.`,
    'Keep every spacing value on the 4px grid.',
    `Controls use ${radius.control}px radius, cards ${radius.card}px, the primary action is a pill.`,
    'Text pairs reach 4.5:1 contrast; touch targets are at least 44px; focus is always visible.',
    'Accent is for actions and links, never for large backgrounds.',
    'Shadows only on floating elements; no decorative gradients or emoji icons.',
    'Motion is 150 to 250 ms ease-out and respects reduced motion.',
  ];
}

export function buildPrompt(
  brief: Pick<Brief, 'name' | 'whatItDoes' | 'audience'>,
  tokens: SystemTokens,
  voice: Voice,
  rules: string[],
): string {
  const l = tokens.color.light;
  const d = tokens.color.dark;
  const heading = tokens.type.fonts.heading;
  const body = tokens.type.fonts.body;
  const sizes = Object.entries(tokens.type.scale)
    .map(([k, v]) => `${k} ${v.size}px/${v.lineHeight}`)
    .join(', ');
  const spacing = Object.values(tokens.spacing.scale).join(', ');
  const lines = [
    `Design every screen of ${brief.name} with this design system.`,
    `${brief.name}: ${brief.whatItDoes.replace(/[.]+$/, '')}. Audience: ${brief.audience.replace(/[.]+$/, '')}.`,
    '',
    'Colors (light): ' +
      Object.entries(l)
        .map(([k, v]) => `${k} ${v}`)
        .join(', ') +
      '.',
    'Colors (dark): ' +
      Object.entries(d)
        .map(([k, v]) => `${k} ${v}`)
        .join(', ') +
      '.',
    `Type: headings in ${heading?.stack[0] ?? 'serif'} ${heading?.weight ?? 500}, body in ${body?.stack[0] ?? 'sans-serif'} ${body?.weight ?? 400}. Scale: ${sizes}.`,
    `Spacing (px): ${spacing}. Radius: ${Object.entries(tokens.radius)
      .map(([k, v]) => `${k} ${v}px`)
      .join(', ')}.`,
    `Shadow for floating elements: ${tokens.shadow.float ?? 'none'}.`,
    '',
    'Rules:',
    ...rules.map((r) => `- ${r}`),
    '',
    `Voice: ${voice.summary} Avoid: ${voice.dont.slice(0, 8).join(', ')}.`,
    'Use real content, not placeholder copy.',
  ];
  return lines.join('\n');
}

export interface SystemParts {
  brief: Brief;
  palette: Palette;
  type: TypeSystem;
  voice: Voice;
  spacing: SpacingScale;
  radius: RadiusScale;
}

/** Assemble the full design system. Conforms to `DesignSystem` from ../systems. */
export function buildSystem(parts: SystemParts): DesignSystem {
  const tokens = buildTokens(parts.palette, parts.type, parts.spacing, parts.radius);
  const rules = buildRules(parts.type, parts.radius);
  const name = parts.brief.name.replace(/[\r\n]+/g, ' ').slice(0, 80);
  return {
    slug: slugify(parts.brief.name),
    name,
    description: `${parts.brief.feel.join(', ')} system for ${name}.`.slice(0, 300),
    version: 1,
    tokens,
    components: buildComponents(parts.radius),
    rules,
    prompt: buildPrompt(parts.brief, tokens, parts.voice, rules),
    credit: { creator: { name: `${name} (made with the 1press brand builder)`.slice(0, 80) } },
  };
}
