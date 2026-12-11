/**
 * Open Graph images per page type (section 25, P5-05). Typographic cards in the brand palette:
 * satori cannot read the WebP screenshots, and a clean title card reads better in feeds than a
 * shrunken full-page capture. Rendered through the Press lane's card pipeline (fonts, headers).
 */
import { C, CardFooter, cardResponse } from '@/lib/press/card';

export const OG_SIZE = { width: 1200, height: 628 };
export const OG_TYPE = 'image/png';

export function ogCard({
  kicker,
  title,
  detail,
}: {
  kicker: string;
  title: string;
  detail?: string;
}): Promise<Response> {
  return withCdnCache(render({ kicker, title, detail }));
}

/** Edge caches (Vercel) honor CDN-Cache-Control; one render per page per day at most. */
async function withCdnCache(res: Promise<Response>): Promise<Response> {
  const r = await res;
  r.headers.set('cdn-cache-control', 'public, s-maxage=86400, stale-while-revalidate=604800');
  return r;
}

function render({
  kicker,
  title,
  detail,
}: {
  kicker: string;
  title: string;
  detail?: string;
}): Promise<Response> {
  const size = title.length > 70 ? 54 : title.length > 40 ? 64 : 76;
  return cardResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 72,
        background: C.canvas,
        fontFamily: 'Sans',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div
          style={{
            display: 'flex',
            alignSelf: 'flex-start',
            padding: '8px 20px',
            borderRadius: 999,
            background: C.accentSoft,
            color: C.accent,
            fontSize: 26,
          }}
        >
          {kicker}
        </div>
        <div
          style={{
            fontFamily: 'Fraunces',
            fontSize: size,
            lineHeight: 1.1,
            color: C.ink,
            maxWidth: 1000,
          }}
        >
          {title.length > 110 ? `${title.slice(0, 107)}…` : title}
        </div>
        {detail ? (
          <div style={{ fontSize: 30, color: C.muted, maxWidth: 1000, lineHeight: 1.4 }}>
            {detail.length > 140 ? `${detail.slice(0, 137)}…` : detail}
          </div>
        ) : null}
      </div>
      <CardFooter text="taste, in one press" />
    </div>,
    'x',
    { maxAge: 86400 },
  );
}
