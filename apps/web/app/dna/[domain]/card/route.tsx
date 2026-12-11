/** GET /dna/[domain]/card: the Taste DNA share card (1200x628 PNG), also its Open Graph image. */
import { getBuiltinTaste } from '@1press/taste/press/index';
import { C, CardFooter, cardResponse } from '@/lib/press/card';
import { getDna, readPalette, readType } from '@/lib/press/dna';
import { normalizeDomain } from '@/lib/press/validate';

export async function GET(req: Request, ctx: { params: Promise<{ domain: string }> }) {
  const { domain: raw } = await ctx.params;
  const check = normalizeDomain(raw);
  if (!check.ok) return new Response('Not found', { status: 404 });
  const row = await getDna(check.domain);
  if (!row?.captured_at) return new Response('Not found', { status: 404 });
  const palette = readPalette(row.palette).slice(0, 6);
  const type = readType(row.type);
  const head = type.fonts.find((f) => f.role === 'head') ?? type.fonts[0];
  const body = type.fonts.find((f) => f.role === 'body') ?? type.fonts[1] ?? head;
  const nearest = row.taste_id ? getBuiltinTaste(row.taste_id) : null;
  const download = new URL(req.url).searchParams.has('download')
    ? `1press-taste-dna-${check.domain}.png`
    : null;
  const title = `The taste of ${check.domain}`;

  return cardResponse(
    <div
      style={{
        width: 1200,
        height: 628,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 56,
        background: C.canvas,
        color: C.ink,
        fontFamily: 'Sans',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 32 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 820 }}>
          <span
            style={{
              fontFamily: 'Fraunces',
              fontSize: title.length > 34 ? 48 : 60,
              lineHeight: 1.08,
            }}
          >
            {title}
          </span>
          <span style={{ fontSize: 28, lineHeight: 1.35, color: C.ink }}>{row.summary}</span>
        </div>
        {row.score !== null ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              padding: '14px 22px',
              borderRadius: 16,
              background: C.surface,
              border: `2px solid ${C.line}`,
              alignSelf: 'flex-start',
            }}
          >
            <span style={{ fontSize: 20, color: C.muted }}>Taste score</span>
            <span style={{ fontFamily: 'Fraunces', fontSize: 64, lineHeight: 1 }}>{row.score}</span>
          </div>
        ) : null}
      </div>
      <div style={{ display: 'flex', gap: 16 }}>
        {palette.map((c) => (
          <div key={c.hex} style={{ display: 'flex', flexDirection: 'column', gap: 8, width: 160 }}>
            <div
              style={{
                display: 'flex',
                height: 96,
                borderRadius: 14,
                background: c.hex,
                border: `2px solid ${C.line}`,
              }}
            />
            <span style={{ fontSize: 20, color: C.muted }}>{c.hex}</span>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <CardFooter text="Taste DNA on 1press.com" />
        <span style={{ fontSize: 22, color: C.muted }}>
          {[
            head ? `${head.family} headlines` : null,
            body && body !== head ? `${body.family} body` : null,
            nearest ? `closest to ${nearest.label}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </div>
    </div>,
    'x',
    { download, maxAge: 3600 },
  );
}
