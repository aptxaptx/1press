/**
 * Shared contract for every free tool (CLAUDE.md section 16). Each tool produces a partial
 * ToolTokens; the system exporter merges partials into one design system and renders it in
 * every export format. Every tool also produces a plain-language prompt.
 */

/** A 50..950 ramp keyed by step, values are lowercase #rrggbb. */
export type Ramp = Record<RampStep, string>;
export type RampStep =
  '50' | '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900' | '950';
export const RAMP_STEPS: RampStep[] = [
  '50',
  '100',
  '200',
  '300',
  '400',
  '500',
  '600',
  '700',
  '800',
  '900',
  '950',
];

/** Semantic roles for one theme (light or dark). Values are #rrggbb. */
export interface ThemeColors {
  canvas: string;
  surface: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  success: string;
  warning: string;
  danger: string;
}

export interface ColorTokens {
  brand: string;
  ramps: { brand: Ramp; neutral: Ramp; success: Ramp; warning: Ramp; danger: Ramp };
  light: ThemeColors;
  dark: ThemeColors;
}

export interface TypeStep {
  /** Token name, e.g. "text-1" (smallest) .. "text-6". */
  name: string;
  size: number;
  lineHeight: number;
  /** Suggested use: caption, body, lead, h3, h2, h1. */
  use: string;
}

export interface TypeTokens {
  headFamily: string;
  bodyFamily: string;
  monoFamily: string;
  headWeight: number;
  bodyWeight: number;
  strongWeight: number;
  base: number;
  ratio: number;
  steps: TypeStep[];
}

export interface SpaceTokens {
  grid: 4 | 8;
  /** name -> px, e.g. { "space-1": 4, ... } */
  space: Record<string, number>;
  radius: Record<string, number>;
  /** name -> CSS box-shadow value */
  shadow: Record<string, string>;
  motion: { durations: Record<string, number>; easing: Record<string, string> };
}

export interface IconTokens {
  set: 'lucide' | 'phosphor' | 'heroicons';
  size: number;
  stroke: number;
  /** Chosen icon names. */
  icons: string[];
}

export interface LogoTokens {
  name: string;
  /** Monochrome SVG markup of the chosen wordmark or mark. */
  svg: string;
  style: string;
}

/** The merged result of any number of tools. Every part is optional. */
export interface ToolTokens {
  name?: string;
  color?: ColorTokens;
  type?: TypeTokens;
  space?: SpaceTokens;
  icons?: IconTokens;
  logo?: LogoTokens;
}

export type ToolId =
  | 'color-palette'
  | 'contrast-checker'
  | 'type-scale'
  | 'spacing-radius'
  | 'icon-picker'
  | 'logo-starter'
  | 'screenshot-to-tokens'
  | 'taste-dna'
  | 'taste-checker'
  | 'system-exporter';

/** What every tool hands to the UI's export panel. */
export interface ToolOutput {
  tool: ToolId;
  tokens: ToolTokens;
  /** A prompt a builder pastes into Claude Code, Cursor, v0 and so on. */
  prompt: string;
}
