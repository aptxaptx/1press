/**
 * Brand sheet PDF (P10-04): one A4 page with the palette, type, logo, voice and a credit line.
 * Built with pdf-lib and its standard fonts (no font files to ship), so text is limited to
 * WinAnsi; anything else is replaced before drawing.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type { Brand } from './brandState';

const W = 595.28;
const H = 841.89;
const M = 48;

function color(hex: string) {
  const n = /^#([0-9a-f]{6})$/i.exec(hex)?.[1] ?? '000000';
  return rgb(
    parseInt(n.slice(0, 2), 16) / 255,
    parseInt(n.slice(2, 4), 16) / 255,
    parseInt(n.slice(4, 6), 16) / 255,
  );
}

/** Keep text inside WinAnsi (standard PDF fonts); swap smart punctuation, drop the rest. */
export function pdfSafe(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .normalize('NFKD')
    .replace(/[^\x20-\x7e\xa0-\xff]/g, '');
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of pdfSafe(text).split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > width && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Draw the filled rects of a generated grid mark SVG at (x, y) with the given size. */
function drawMark(
  page: PDFPage,
  svg: string,
  x: number,
  y: number,
  size: number,
  fill: ReturnType<typeof rgb>,
) {
  const scale = size / 64;
  for (const m of svg.matchAll(
    /<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g,
  )) {
    const [rx, ry, rw, rh] = [m[1], m[2], m[3], m[4]].map(Number) as [
      number,
      number,
      number,
      number,
    ];
    page.drawRectangle({
      x: x + rx * scale,
      y: y + size - (ry + rh) * scale,
      width: rw * scale,
      height: rh * scale,
      color: fill,
    });
  }
}

export async function brandSheetPdf(
  brand: Brand,
  opts: { systemUrl?: string } = {},
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const name = pdfSafe(brand.brief.name);
  doc.setTitle(`${name} brand sheet`);
  doc.setAuthor('1press brand builder');
  doc.setSubject(`Brand sheet for ${name}`);
  doc.setCreator('1press.com');
  doc.setProducer('1press.com');

  const page = doc.addPage([W, H]);
  const serif = await doc.embedFont(StandardFonts.TimesRoman);
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const roles = brand.palette.roles.light;
  const ink = color(roles.ink);
  const muted = color(roles.muted);
  const line = color(roles.line);

  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: color(roles.canvas) });

  let y = H - M;
  const text = (t: string, x: number, size: number, font: PDFFont = sans, c = ink) =>
    page.drawText(pdfSafe(t), { x, y, size, font, color: c });
  const heading = (t: string) => {
    y -= 30;
    text(t, M, 15, serif);
    y -= 8;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: line });
    y -= 18;
  };

  // Header: mark, name, feel, what it does.
  const mark = brand.logos.find((l) => l.kind === 'mark');
  if (mark) drawMark(page, mark.svg, M, y - 44, 44, color(roles.accent));
  y -= 30;
  text(name, M + 60, 30, serif);
  y -= 22;
  text(brand.brief.feel.join(' / '), M + 60, 11, sans, muted);
  y -= 26;
  for (const l of wrap(brand.brief.whatItDoes, sans, 11, W - 2 * M)) {
    text(l, M, 11);
    y -= 15;
  }

  // Palette: light and dark roles, then the brand ramp.
  heading('Palette');
  const roleKeys = [
    'canvas',
    'surface',
    'ink',
    'muted',
    'accent',
    'accentSoft',
    'success',
    'warning',
    'danger',
  ] as const;
  const sw = (W - 2 * M - 8 * 6) / 9;
  for (const mode of ['light', 'dark'] as const) {
    text(mode === 'light' ? 'Light' : 'Dark', M, 9, bold, muted);
    y -= 34;
    roleKeys.forEach((k, i) => {
      const x = M + i * (sw + 6);
      const hex = brand.palette.roles[mode][k];
      page.drawRectangle({
        x,
        y,
        width: sw,
        height: 26,
        color: color(hex),
        borderColor: line,
        borderWidth: 0.5,
      });
      page.drawText(pdfSafe(k), { x, y: y - 10, size: 6.5, font: sans, color: muted });
      page.drawText(hex, { x, y: y - 19, size: 6.5, font: mono, color: ink });
    });
    y -= 36;
  }
  const steps = Object.entries(brand.palette.brand.light);
  const rw = (W - 2 * M) / steps.length;
  text('Brand ramp', M, 9, bold, muted);
  y -= 24;
  steps.forEach(([step, hex], i) => {
    page.drawRectangle({ x: M + i * rw, y, width: rw, height: 18, color: color(hex) });
    page.drawText(step, { x: M + i * rw + 2, y: y - 9, size: 6.5, font: mono, color: muted });
  });
  y -= 14;

  // Type.
  heading('Type');
  const p = brand.type.pairing;
  text(`Headings: ${p.heading} ${p.headingWeight}`, M, 11);
  y -= 15;
  text(`Body: ${p.body} ${p.bodyWeight}    Code: ${p.mono}`, M, 11);
  y -= 15;
  for (const l of wrap(p.note, sans, 9.5, W - 2 * M)) {
    text(l, M, 9.5, sans, muted);
    y -= 13;
  }
  y -= 4;
  text(
    `Scale (ratio ${brand.type.ratio}): ` +
      brand.type.scale
        .map((s) => `${s.name} ${s.size}/${Math.round(s.size * s.lineHeight)}`)
        .join('   '),
    M,
    9,
    mono,
  );
  y -= 4;

  // Logo concepts.
  heading('Logo');
  if (mark) drawMark(page, mark.svg, M, y - 40, 40, ink);
  text(brand.brief.name, M + 56, 26, bold);
  y -= 30;
  text(
    `Monochrome first. ${brand.logos.length} SVG concepts: ${brand.logos.map((l) => l.label.toLowerCase()).join(', ')}.`,
    M + 56,
    9.5,
    sans,
    muted,
  );
  y -= 6;

  // Voice.
  heading('Voice');
  for (const l of wrap(brand.voice.summary, sans, 11, W - 2 * M)) {
    text(l, M, 11);
    y -= 15;
  }
  y -= 2;
  for (const pr of brand.voice.principles.slice(0, 4)) {
    const lines = wrap(`${pr.title}. ${pr.detail}`, sans, 9.5, W - 2 * M - 12);
    for (const [i, l] of lines.entries()) {
      text(i === 0 ? `- ${l}` : `  ${l}`, M, 9.5);
      y -= 13;
    }
  }
  y -= 4;
  text(`Use: ${brand.voice.do.slice(0, 6).join(', ')}`, M, 9.5, sans, muted);
  y -= 13;
  text(`Avoid: ${brand.voice.dont.slice(0, 8).join(', ')}`, M, 9.5, sans, muted);

  // Footer credit.
  const credit = `Made with the 1press brand builder${opts.systemUrl ? `: ${opts.systemUrl}` : ' (1press.com)'}`;
  page.drawText(pdfSafe(credit), { x: M, y: M - 16, size: 8, font: sans, color: muted });

  return doc.save();
}
