/**
 * A page sample: what the capture worker records from a rendered page, and what the taste
 * rules score. Shared contract between apps/workers (producer) and packages/taste (consumer).
 */
export interface StyleSample {
  /** Tag name, lowercase. */
  tag: string;
  /** Visible text of the element, trimmed, at most 200 chars. Empty for non-text elements. */
  text: string;
  /** Bounding box in CSS px relative to the document. */
  box: { x: number; y: number; w: number; h: number };
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  lineHeight: number | null;
  letterSpacing: number | null;
  textTransform: string;
  color: string;
  backgroundColor: string;
  /** Background color actually behind the element (nearest opaque ancestor), for contrast. */
  effectiveBackground: string;
  backgroundImage: string;
  borderRadius: number;
  boxShadow: string;
  /** Margin and padding values in px: [top, right, bottom, left]. */
  margin: [number, number, number, number];
  padding: [number, number, number, number];
  gap: number | null;
  /** True for links, buttons, inputs and elements with an interactive role. */
  interactive: boolean;
  role: string | null;
  /** Computed filter / backdrop-filter / text-shadow summary, for "effects" checks. */
  effects: string;
}

export interface PageSample {
  url: string;
  title: string;
  viewport: { width: number; height: number };
  theme: 'light' | 'dark';
  /** Up to ~1,500 visible elements in document order. */
  elements: StyleSample[];
  /** Headings in order with level. */
  headings: { level: number; text: string }[];
  /** All visible text, whitespace collapsed. Used for copy rules and OCR text on web. */
  text: string;
  /** Whether the page has a visible :focus style for interactive elements (probed by tabbing). */
  focusVisible: boolean | null;
  /** CSS custom properties declared on :root, if any. */
  rootVars: Record<string, string>;
}

export type Severity = 'high' | 'medium' | 'low';

export interface Mark {
  rule: string;
  severity: Severity;
  title: string;
  detail: string;
  fix: string;
  /** /learn slug, e.g. "foundations/typography". */
  learn: string;
  /** Optional evidence (selectors, values). */
  evidence?: string[];
}

export interface TasteResult {
  score: number;
  marks: Mark[];
  /** Per-rule sub-scores, 0..1. */
  rules: Record<string, number>;
}
