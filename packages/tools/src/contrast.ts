/**
 * Contrast checker tool (CLAUDE.md section 16): WCAG AA and AAA for any pair, plus the nearest
 * passing text color for each level.
 */
import {
  contrastRatio,
  formatRatio,
  nearestPassingColor,
  normalizeHex,
  toHex,
} from '@1press/taste/color';

export interface ContrastResult {
  /** Normalized #rrggbb of the inputs. */
  fg: string;
  bg: string;
  ratio: number;
  /** Ratio as WCAG tools show it, rounded down to 2 decimals, e.g. "4.47". */
  ratioText: string;
  /** 4.5:1 */
  aaNormal: boolean;
  /** 3:1 */
  aaLarge: boolean;
  /** 7:1 */
  aaaNormal: boolean;
  /** 4.5:1 */
  aaaLarge: boolean;
  /** UI parts and focus rings, 3:1 (WCAG 1.4.11). */
  ui: boolean;
  /** Nearest text color reaching 4.5:1 on bg (fg itself when it already passes). */
  nearestAA: string;
  /** Nearest text color reaching 7:1 on bg. */
  nearestAAA: string;
  /** Nearest color reaching 3:1 on bg, for large text and UI parts. */
  nearestUi3: string;
}

/** Check a text and background pair. Returns null when either color cannot be parsed. */
export function checkContrast(fg: string, bg: string): ContrastResult | null {
  const f = normalizeHex(fg);
  const b = normalizeHex(bg);
  if (!f || !b) return null;
  const ratio = contrastRatio(f, b);
  return {
    fg: f,
    bg: b,
    ratio,
    ratioText: formatRatio(ratio),
    aaNormal: ratio >= 4.5,
    aaLarge: ratio >= 3,
    aaaNormal: ratio >= 7,
    aaaLarge: ratio >= 4.5,
    ui: ratio >= 3,
    nearestAA: toHex(nearestPassingColor(f, b, 4.5)),
    nearestAAA: toHex(nearestPassingColor(f, b, 7)),
    nearestUi3: toHex(nearestPassingColor(f, b, 3)),
  };
}

/** A plain prompt telling an AI coding tool how to use (or fix) this pair. */
export function contrastPrompt(result: ContrastResult, fg: string, bg: string): string {
  const pair = `text ${result.fg} on background ${result.bg}`;
  const head = `Check the color pair ${fg} on ${bg}: ${pair} has a contrast ratio of ${result.ratioText}:1.`;
  if (result.aaaNormal) {
    return `${head} It passes WCAG AA and AAA for all text sizes. Keep these exact hex values.`;
  }
  if (result.aaNormal) {
    return [
      head,
      'It passes WCAG AA for all text sizes but not AAA for body text.',
      `Keep it for body text, or use ${result.nearestAAA} instead of ${result.fg} where AAA matters (long reading, small sizes).`,
    ].join(' ');
  }
  const lines = [
    head,
    `It fails WCAG AA for body text. Replace the text color ${result.fg} with ${result.nearestAA} wherever it sits on ${result.bg}.`,
  ];
  if (result.aaLarge) {
    lines.push('The original pair may stay only for text 24px and up, or 18.66px bold and up.');
  } else {
    lines.push(
      `It also fails for large text and UI parts; use at least ${result.nearestUi3} for borders, icons and focus rings on this background.`,
    );
  }
  lines.push('Do not change the background, and keep the same hue.');
  return lines.join(' ');
}

export interface ContrastExport {
  text: string;
  background: string;
  ratio: number;
}

/** The tiny JSON export for a checked pair, ratio rounded to 2 decimals. Null when unparseable. */
export function contrastExport(fg: string, bg: string): ContrastExport | null {
  const f = normalizeHex(fg);
  const b = normalizeHex(bg);
  if (!f || !b) return null;
  return { text: f, background: b, ratio: Math.round(contrastRatio(f, b) * 100) / 100 };
}
