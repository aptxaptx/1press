import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Block, Inline } from '@1press/community/markdown';
import type { EmbeddedScreen } from '@/lib/community/weekly';
import m from './markdown.module.css';

function inline(c: readonly Inline[]): ReactNode[] {
  return c.map((n, i) => {
    if (n.t === 'text') return n.v;
    if (n.t === 'strong') return <strong key={i}>{n.v}</strong>;
    if (n.t === 'code') return <code key={i}>{n.v}</code>;
    return n.href.startsWith('/') ? (
      <Link key={i} href={n.href}>
        {n.v}
      </Link>
    ) : (
      <a key={i} href={n.href} rel="noopener">
        {n.v}
      </a>
    );
  });
}

/**
 * Renders the weekly markdown subset (packages/community/src/markdown.ts) with React, so text is
 * escaped. Screen embeds become credited figures; `screenActions` adds save and collect controls.
 */
export function Markdown({
  blocks,
  screens,
  screenActions,
}: {
  blocks: readonly Block[];
  screens: Map<string, EmbeddedScreen>;
  screenActions?: (s: EmbeddedScreen) => ReactNode;
}) {
  return (
    <div className={m.prose}>
      {blocks.map((b, i) => {
        if (b.t === 'p') return <p key={i}>{inline(b.c)}</p>;
        if (b.t === 'h')
          return b.level === 2 ? <h2 key={i}>{inline(b.c)}</h2> : <h3 key={i}>{inline(b.c)}</h3>;
        if (b.t !== 'img') {
          const items = b.items.map((it, j) => <li key={j}>{inline(it)}</li>);
          return b.t === 'ul' ? <ul key={i}>{items}</ul> : <ol key={i}>{items}</ol>;
        }
        if (b.src.kind === 'path') {
          return (
            <figure key={i} className={m.figure}>
              <img src={b.src.path} alt={b.alt} loading="lazy" />
              {b.alt ? <figcaption>{b.alt}</figcaption> : null}
            </figure>
          );
        }
        const s = screens.get(b.src.id);
        if (!s) return null;
        return (
          <figure key={i} className={m.figure}>
            <Link href={`/screens/${s.id}`} className={m.shot}>
              <img
                src={s.imageUrl}
                alt={b.alt || s.altText || `${s.appName ?? 'Library'} screen`}
                width={s.width}
                height={s.height}
                loading="lazy"
              />
            </Link>
            <figcaption className={m.caption}>
              <span>
                {b.alt ? `${b.alt}. ` : ''}
                {s.appName && s.appSlug ? (
                  <>
                    Screen from <Link href={`/a/${s.appSlug}`}>{s.appName}</Link>.
                  </>
                ) : (
                  'Screen from the library.'
                )}
              </span>
              {screenActions ? <span className={m.actions}>{screenActions(s)}</span> : null}
            </figcaption>
          </figure>
        );
      })}
    </div>
  );
}
