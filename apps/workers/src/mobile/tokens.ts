import sharp from 'sharp';

/**
 * Mobile screens have no computed CSS, so tokens are estimated from pixels (section 21 step 4).
 * Without a vision model key this is a color-only estimate: background, text and accent from a
 * quantized histogram. Type and spacing need the vision model and are left empty.
 */
export interface EstimatedTokens {
  background: string;
  text: string;
  accent: string | null;
  palette: { hex: string; share: number }[];
  estimatedBy: 'pixels' | 'vision';
}

const hex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const lum = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const sat = (r: number, g: number, b: number) => {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  return mx === 0 ? 0 : (mx - mn) / mx;
};

export async function estimateTokensFromImage(img: Buffer): Promise<EstimatedTokens> {
  const { data, info } = await sharp(img)
    .resize(96, 96, { fit: 'fill', kernel: 'nearest' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const counts = new Map<string, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += info.channels) {
    // 4-bit buckets per channel, averaged inside the bucket.
    const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
    const k = `${r >> 4},${g >> 4},${b >> 4}`;
    const c = counts.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
    c.n++;
    c.r += r;
    c.g += g;
    c.b += b;
    counts.set(k, c);
  }
  const total = data.length / info.channels;
  const colors = [...counts.values()]
    .map((c) => ({
      r: Math.round(c.r / c.n),
      g: Math.round(c.g / c.n),
      b: Math.round(c.b / c.n),
      share: c.n / total,
    }))
    .sort((a, b) => b.share - a.share);
  const bg = colors[0]!;
  const bgL = lum(bg.r, bg.g, bg.b);
  const text = colors
    .filter((c) => c.share > 0.002)
    .sort((a, b) => Math.abs(lum(b.r, b.g, b.b) - bgL) - Math.abs(lum(a.r, a.g, a.b) - bgL))[0]!;
  const accent =
    colors.filter(
      (c) => c.share > 0.003 && sat(c.r, c.g, c.b) > 0.45 && Math.max(c.r, c.g, c.b) > 60,
    )[0] ?? null;
  return {
    background: hex(bg.r, bg.g, bg.b),
    text: hex(text.r, text.g, text.b),
    accent: accent ? hex(accent.r, accent.g, accent.b) : null,
    palette: colors
      .slice(0, 6)
      .map((c) => ({ hex: hex(c.r, c.g, c.b), share: Number(c.share.toFixed(3)) })),
    estimatedBy: 'pixels',
  };
}
