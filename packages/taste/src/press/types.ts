/**
 * Press my app contracts (CLAUDE.md section 12). Shared by apps/web (press page, result page),
 * apps/workers (press pipeline) and services/mcp (press tool) through the JSON shapes below.
 */
import type { Mark } from '../sample';

/** One color scheme of a taste. Every value is a hex color. */
export interface TastePalette {
  canvas: string;
  surface: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  onAccent: string;
  accentSoft: string;
  success: string;
  warning: string;
  danger: string;
}

export interface TasteFont {
  /** CSS font-family stack, free or system fonts only. */
  family: string;
  weight: number;
  /** Letter spacing in em. */
  tracking: number;
}

export interface TasteTokens {
  color: { light: TastePalette; dark: TastePalette };
  /** Which scheme the taste is known for; the reprint renders in it. */
  scheme: 'light' | 'dark';
  type: {
    head: TasteFont;
    body: TasteFont;
    mono: string;
    /** Type scale in px, ascending, 4 to 7 steps. */
    scale: number[];
    leading: { body: number; head: number };
  };
  space: {
    grid: 4 | 8;
    /** Section padding in px at desktop. */ section: number;
    /** Gap between items. */ gap: number;
  };
  radius: { control: number; card: number; pill: boolean };
  shadow: { float: string };
  motion: { duration: number; easing: string };
  density: 'compact' | 'regular' | 'airy';
}

export type TasteKind = 'builtin' | 'system';

export interface Taste {
  /** Stable id: builtin slug (e.g. "linear") or "system:<slug>". */
  id: string;
  name: string;
  kind: TasteKind;
  /** Short label shown in the picker, e.g. "Linear-inspired". */
  label: string;
  /** One sentence on what the taste feels like. */
  summary: string;
  /** Three to five words a designer would use. */
  traits: string[];
  /** Who inspired it. Reprints say "inspired by", never "by" or "official". */
  inspiredBy: { name: string; url: string };
  /** Credit line shown wherever the taste is used. */
  credit: string;
  tokens: TasteTokens;
  /** One prompt that makes any app follow this taste. */
  masterPrompt: string;
  /** Style vector used by "surprise me" (see styleVector in surprise.ts). */
  vector: number[];
}

export type PressStatus = 'queued' | 'capturing' | 'scoring' | 'reprinting' | 'done' | 'failed';
export const PRESS_STATUSES: PressStatus[] = [
  'queued',
  'capturing',
  'scoring',
  'reprinting',
  'done',
  'failed',
];

export type PressInputKind = 'url' | 'upload';

/** Content outline of the pressed page: real content, logos and brand images removed. */
export interface OutlineAction {
  label: string;
  primary: boolean;
}

export interface OutlineSection {
  kind: 'hero' | 'features' | 'pricing' | 'list' | 'form' | 'quote' | 'cta' | 'content' | 'footer';
  heading: string | null;
  /** Short body copy, at most a few sentences. */
  body: string[];
  /** Item cards, e.g. features or plans. */
  items: { title: string; body: string; meta?: string }[];
  actions: OutlineAction[];
}

export interface PressOutline {
  /** Product name as text (never a logo image). */
  name: string;
  nav: string[];
  sections: OutlineSection[];
}

/** What the result page and the MCP press tool return. */
export interface PressResult {
  id: string;
  status: PressStatus;
  inputUrl: string | null;
  inputKind: PressInputKind;
  tasteId: string;
  score: number | null;
  /** Top five marks, most severe first. */
  marks: Mark[];
  tokens: TasteTokens | null;
  prompt: string | null;
  beforeUrl: string | null;
  afterUrl: string | null;
  public: boolean;
  createdAt: string;
  durationMs: number | null;
  error: string | null;
}
