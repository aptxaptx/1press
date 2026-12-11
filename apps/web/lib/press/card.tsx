/**
 * Share cards for Press my app results and Taste DNA (section 12 step 5, P2-08, P2-09).
 * Rendered with next/og (satori), which reads woff but not woff2 or WebP, so cards use the JPEG
 * thumbnails the worker writes and a woff copy of Fraunces kept next to this file.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import type { ReactElement } from 'react';
import { repoRoot } from './storage';

export const CARD_SIZES = {
  x: { width: 1200, height: 628 },
  linkedin: { width: 1200, height: 627 },
  instagram: { width: 1080, height: 1080 },
} as const;

export type CardFormat = keyof typeof CARD_SIZES;

export function isCardFormat(v: string): v is CardFormat {
  return Object.hasOwn(CARD_SIZES, v);
}

/** Brand colors from section 30 (light). Cards are always light so they read in every feed. */
export const C = {
  canvas: '#f3f2fa',
  surface: '#ffffff',
  ink: '#1c1b3a',
  muted: '#5d5b7a',
  line: '#e3e1f0',
  accent: '#5b45e0',
  accentSoft: '#ebe7ff',
} as const;

const fontCache = new Map<string, Promise<ArrayBuffer>>();

function font(file: string): Promise<ArrayBuffer> {
  let p = fontCache.get(file);
  if (!p) {
    p = readFile(
      path.join(/* turbopackIgnore: true */ repoRoot(), 'apps/web/lib/press/fonts', file),
    ).then((b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    fontCache.set(file, p);
  }
  return p;
}

/** Render a card element at the format's size. `download` adds an attachment header. */
export async function cardResponse(
  el: ReactElement,
  format: CardFormat,
  opts: { download?: string | null; maxAge?: number } = {},
): Promise<Response> {
  const size = CARD_SIZES[format];
  const img = new ImageResponse(el, {
    ...size,
    // Headlines in Fraunces; body in Geist (ships with next/og) since Bricolage only exists as woff2 here.
    fonts: [
      { name: 'Sans', data: await font('Geist-Regular.ttf'), weight: 400, style: 'normal' },
      {
        name: 'Fraunces',
        data: await font('fraunces-latin-500-normal.woff'),
        weight: 500,
        style: 'normal',
      },
    ],
  });
  const body = await img.arrayBuffer();
  const headers: Record<string, string> = {
    'content-type': 'image/png',
    'content-length': String(body.byteLength),
    'cache-control':
      opts.maxAge === 0 ? 'private, no-store' : `public, max-age=${opts.maxAge ?? 86400}`,
    'x-content-type-options': 'nosniff',
  };
  if (opts.download) headers['content-disposition'] = `attachment; filename="${opts.download}"`;
  return new Response(body, { headers });
}

/** The small press mark and "pressed on 1press.com" line used on every card. */
export function CardFooter({ text = 'pressed on 1press.com' }: { text?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: C.muted, fontSize: 24 }}>
      <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth="1.8">
        <rect x="4" y="4" width="16" height="5" rx="1.5" />
        <path d="M6 9v7h12V9M4 20h16" />
      </svg>
      <span style={{ fontFamily: 'Fraunces', color: C.ink, fontSize: 28 }}>1press</span>
      <span>{text}</span>
    </div>
  );
}

export interface PressCardData {
  subject: string;
  tasteLabel: string;
  inspiredBy: string | null;
  score: number | null;
  before: string | null;
  after: string | null;
}

function Shot({
  src,
  label,
  w,
  h,
  lifted = false,
}: {
  src: string | null;
  label: string;
  w: number;
  h: number;
  lifted?: boolean;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div
        style={{
          display: 'flex',
          width: w,
          height: h,
          borderRadius: 14,
          overflow: 'hidden',
          border: `2px solid ${C.line}`,
          background: C.surface,
          boxShadow: lifted ? '0 24px 48px rgba(28, 27, 58, 0.18)' : 'none',
        }}
      >
        {src ? (
          <img
            src={src}
            width={w}
            height={h}
            alt=""
            style={{ objectFit: 'cover', objectPosition: 'top' }}
          />
        ) : null}
      </div>
      <span style={{ fontSize: 22, color: C.muted }}>{label}</span>
    </div>
  );
}

export function PressCard({ data, format }: { data: PressCardData; format: CardFormat }) {
  const square = format === 'instagram';
  const { width, height } = CARD_SIZES[format];
  const pad = square ? 72 : 56;
  const shotW = square ? 600 : 440;
  const shotH = Math.round((shotW * 10) / 16);
  const title = `${data.subject} in a ${data.tasteLabel} taste`;
  return (
    <div
      style={{
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: pad,
        background: C.canvas,
        color: C.ink,
        fontFamily: 'Sans',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 32,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            maxWidth: square ? 680 : 760,
          }}
        >
          <span
            style={{
              fontFamily: 'Fraunces',
              fontSize: title.length > 48 ? 44 : 54,
              lineHeight: 1.1,
              letterSpacing: -0.5,
            }}
          >
            {title}
          </span>
          {data.inspiredBy ? (
            <span style={{ fontSize: 22, color: C.muted }}>
              Inspired by {data.inspiredBy}, not affiliated.
            </span>
          ) : null}
        </div>
        {data.score !== null ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              padding: '14px 22px',
              borderRadius: 16,
              background: C.surface,
              border: `2px solid ${C.line}`,
            }}
          >
            <span style={{ fontSize: 20, color: C.muted }}>Taste score</span>
            <span style={{ fontFamily: 'Fraunces', fontSize: 64, lineHeight: 1 }}>
              {data.score}
            </span>
          </div>
        ) : null}
      </div>
      {square ? (
        <div
          style={{
            display: 'flex',
            position: 'relative',
            width: width - pad * 2,
            height: shotH * 2 - 120,
          }}
        >
          <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0 }}>
            <Shot src={data.before} label="Before" w={shotW} h={shotH} />
          </div>
          <div
            style={{
              display: 'flex',
              position: 'absolute',
              right: 0,
              top: shotH - 160,
            }}
          >
            <Shot src={data.after} label="After" w={shotW} h={shotH} lifted />
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 24, alignItems: 'center' }}>
          <Shot src={data.before} label="Before" w={shotW} h={shotH} />
          <svg
            width="40"
            height="40"
            viewBox="0 0 24 24"
            fill="none"
            stroke={C.accent}
            strokeWidth="2"
          >
            <path d="M4 12h15M13 6l6 6-6 6" />
          </svg>
          <Shot src={data.after} label="After" w={shotW} h={shotH} />
        </div>
      )}
      <CardFooter />
    </div>
  );
}
