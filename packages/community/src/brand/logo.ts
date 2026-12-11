/**
 * Logo starter: wordmark and simple-mark concepts as standalone SVG strings.
 * Monochrome first (currentColor), deterministic from the name, no external refs, no scripts.
 */
import { hashString, rng } from './util';

export type LogoKind = 'wordmark' | 'monogram' | 'mark' | 'lockup';

export interface LogoConcept {
  id: string;
  kind: LogoKind;
  label: string;
  svg: string;
}

export interface LogoOptions {
  /** Heading font family used for text in the wordmark. */
  fontFamily?: string;
  fontWeight?: number;
  variant?: number;
}

/** Escape text for XML content and attribute values. */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function svg(width: number, height: number, title: string, body: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" ` +
    `width="${width}" height="${height}" role="img" fill="currentColor">` +
    `<title>${escapeXml(title)}</title>${body}</svg>`
  );
}

function fontStack(family: string): string {
  const clean = family.replace(/["'<>&;]/g, '');
  return escapeXml(`'${clean}', system-ui, sans-serif`);
}

function initialOf(name: string): string {
  const ch = [...name.trim()].find((c) => /[\p{L}\p{N}]/u.test(c)) ?? '•';
  return ch.toUpperCase();
}

function textWidth(text: string, size: number): number {
  return Math.ceil([...text].length * size * 0.58);
}

/** A 5x5 mirrored grid mark, like a small stamp. Always has a filled center column cell. */
function gridMark(seed: number, x: number, y: number, size: number, round: boolean): string {
  const rand = rng(seed);
  const cell = size / 5;
  const rects: string[] = [];
  let filled = 0;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 3; col++) {
      const on = rand() > 0.5 || (col === 2 && row === 2);
      if (!on) continue;
      filled++;
      for (const c of col === 2 ? [2] : [col, 4 - col]) {
        const rx = round ? cell / 2 : cell * 0.15;
        rects.push(
          `<rect x="${x + c * cell + 1}" y="${y + row * cell + 1}" width="${cell - 2}" ` +
            `height="${cell - 2}" rx="${rx}"/>`,
        );
      }
    }
  }
  if (filled < 4) {
    rects.push(
      `<rect x="${x + cell + 1}" y="${y + 1}" width="${cell * 3 - 2}" height="${cell - 2}"/>`,
    );
  }
  return rects.join('');
}

/** Three to four concepts: wordmark, monogram, grid mark and a lockup. */
export function buildLogos(name: string, opts: LogoOptions = {}): LogoConcept[] {
  const variant = opts.variant ?? 0;
  const family = opts.fontFamily ?? 'Inter';
  const weight = opts.fontWeight ?? 600;
  const seed = hashString(`${name.toLowerCase()}#${variant}`);
  const rand = rng(seed);
  const display = name.trim();
  const lower = rand() > 0.5 || variant % 2 === 1;
  const word = lower ? display.toLowerCase() : display;
  const tracking = Math.round((rand() * 0.06 - 0.02) * 100) / 100;
  const safeWord = escapeXml(word);
  const font = fontStack(family);

  const size = 48;
  const ww = textWidth(word, size) + 16;
  const wordmark = svg(
    ww,
    64,
    `${display} wordmark`,
    `<text x="8" y="46" font-family="${font}" font-size="${size}" font-weight="${weight}" ` +
      `letter-spacing="${tracking}em">${safeWord}</text>`,
  );

  const initial = escapeXml(initialOf(display));
  const ring = rand() > 0.5;
  const maskId = `knockout-${seed.toString(16)}`;
  const monogram = svg(
    64,
    64,
    `${display} monogram`,
    ring
      ? `<circle cx="32" cy="32" r="29" fill="none" stroke="currentColor" stroke-width="3"/>` +
          `<text x="32" y="43" text-anchor="middle" font-family="${font}" font-size="32" font-weight="${weight}">${initial}</text>`
      : // Knockout letter through a mask keeps the logo one color.
        `<mask id="${maskId}"><rect width="64" height="64" fill="#fff"/>` +
          `<text x="32" y="43" text-anchor="middle" font-family="${font}" font-size="32" ` +
          `font-weight="${weight}" fill="#000">${initial}</text></mask>` +
          `<rect x="2" y="2" width="60" height="60" rx="14" mask="url(#${maskId})"/>`,
  );

  const round = rand() > 0.5;
  const mark = svg(64, 64, `${display} mark`, gridMark(seed ^ 0x9e3779b9, 2, 2, 60, round));

  const lw = 56 + 12 + textWidth(word, 32) + 8;
  const lockup = svg(
    lw,
    56,
    `${display} logo`,
    `<g>${gridMark(seed ^ 0x9e3779b9, 4, 4, 48, round)}</g>` +
      `<text x="68" y="39" font-family="${font}" font-size="32" font-weight="${weight}" ` +
      `letter-spacing="${tracking}em">${safeWord}</text>`,
  );

  return [
    { id: 'wordmark', kind: 'wordmark', label: 'Wordmark', svg: wordmark },
    {
      id: 'monogram',
      kind: 'monogram',
      label: ring ? 'Ring monogram' : 'Solid monogram',
      svg: monogram,
    },
    { id: 'mark', kind: 'mark', label: round ? 'Dot mark' : 'Block mark', svg: mark },
    { id: 'lockup', kind: 'lockup', label: 'Mark and wordmark', svg: lockup },
  ];
}
