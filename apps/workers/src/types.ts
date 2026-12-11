import type { PageSample } from '@1press/taste';

export type Theme = 'light' | 'dark';
export const VIEWPORTS = [390, 768, 1440] as const;
export type Viewport = (typeof VIEWPORTS)[number];

/** One stored image plus its derived sizes. URLs come from the storage adapter. */
export interface StoredImage {
  key: string;
  url: string;
  width: number;
  height: number;
  bytes: number;
  /** Thumbnails by width (320, 640, 1280), WebP. */
  thumbs: Record<number, string>;
  /** Tiny blurred WebP as a data URL for placeholders (D-21). */
  blurDataUrl: string;
}

/** A node of the simplified DOM outline recorded at capture. */
export interface OutlineNode {
  tag: string;
  role: string | null;
  text: string;
  box: { x: number; y: number; w: number; h: number };
  children: OutlineNode[];
}

/** One rendered variant of a page: one viewport, one theme. */
export interface CaptureShot {
  viewport: Viewport;
  theme: Theme;
  /** Full-page image (height capped at 8,000 CSS px). */
  full: StoredImage;
  /** First screen only. */
  view: StoredImage;
  sample: PageSample;
  outline: OutlineNode;
  /** Links found on the page (absolute, same-site first), for flows and site mapping. */
  links: { href: string; text: string; inNav: boolean }[];
}

export interface CaptureResult {
  url: string;
  finalUrl: string;
  title: string;
  status: number;
  shots: CaptureShot[];
  /** True if the page honours prefers-color-scheme: dark (dark render differs from light). */
  hasDarkMode: boolean;
  capturedAt: string;
  timings: Record<string, number>;
}

/** Design system extracted from computed styles (stored in app_versions.design_system). */
export interface DesignSystem {
  palette: {
    hex: string;
    role: 'background' | 'surface' | 'text' | 'muted' | 'accent' | 'border' | 'other';
    share: number;
  }[];
  fonts: { family: string; role: 'heading' | 'body' | 'mono'; share: number }[];
  typeScale: { size: number; count: number }[];
  weights: number[];
  spacing: { base: 4 | 8 | null; values: number[] };
  radius: number[];
  shadows: string[];
  components: { kind: string; count: number; sample: Record<string, string | number> }[];
  dark: { background: string; text: string } | null;
}

/** Tags for one screen (from Claude or the heuristic tagger). */
export interface ScreenTags {
  screenType: string;
  uiElements: string[];
  styles: string[];
  title: string;
  altText: string;
  summary: string;
  /** 0..1; under 0.6 is routed to curators (section 19). */
  confidence: number;
  tagger: 'claude' | 'heuristic';
}
