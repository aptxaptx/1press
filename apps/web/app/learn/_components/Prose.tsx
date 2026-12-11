import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { findTerm, linkGlossary, safeLessonHref, type MdInline } from '@1press/tools/learn/client';
import { glossarySlugFromHref } from '../_lib/glossaryLinks';
import s from '../learn.module.css';

/**
 * Per-page glossary linking state. Create one per render: `linked` holds every term already
 * linked on the page (auto or by hand), so each term is linked once per page.
 */
export interface GlossaryContext {
  linked: Set<string>;
  /** Hand-written glossary links already rendered; a second one renders as plain text. */
  explicitDone: Set<string>;
  /** Terms never to auto-link (the term of the current glossary page). */
  exclude?: string[];
}

export function newGlossaryContext(
  seed: Iterable<string> = [],
  exclude?: string[],
): GlossaryContext {
  return { linked: new Set(seed), explicitDone: new Set(), exclude };
}

/**
 * Plain text with glossary terms linked (first occurrence per page only). These are plain
 * functions, not components, so the shared context is updated in document order at call time.
 */
export function glossaryText(text: string, ctx: GlossaryContext): ReactNode[] {
  const segments = linkGlossary(text, { alreadyLinked: ctx.linked, exclude: ctx.exclude });
  return segments.map((seg, i) =>
    'slug' in seg ? (
      <Link
        key={i}
        href={`/glossary/${seg.slug}`}
        className={s.term}
        title={findTerm(seg.slug)?.short}
      >
        {seg.text}
      </Link>
    ) : (
      <Fragment key={i}>{seg.text}</Fragment>
    ),
  );
}

/** Render inline Markdown nodes. `terms` turns glossary auto-linking on (off inside links and headings). */
export function inline(
  nodes: readonly MdInline[],
  ctx: GlossaryContext,
  terms = true,
): ReactNode[] {
  return nodes.map((n, i) => renderNode(n, i, ctx, terms));
}

function renderNode(n: MdInline, key: number, ctx: GlossaryContext, terms: boolean): ReactNode {
  switch (n.type) {
    case 'text':
      return terms ? (
        <Fragment key={key}>{glossaryText(n.value, ctx)}</Fragment>
      ) : (
        <Fragment key={key}>{n.value}</Fragment>
      );
    case 'code':
      return <code key={key}>{n.value}</code>;
    case 'strong':
      return <strong key={key}>{inline(n.children, ctx, terms)}</strong>;
    case 'em':
      return <em key={key}>{inline(n.children, ctx, terms)}</em>;
    case 'link': {
      const inner = inline(n.children, ctx, false);
      const href = safeLessonHref(n.href);
      if (!href) return <span key={key}>{inner}</span>;
      const slug = glossarySlugFromHref(href);
      if (slug) {
        if (ctx.explicitDone.has(slug)) return <span key={key}>{inner}</span>;
        ctx.explicitDone.add(slug);
        ctx.linked.add(slug);
        return (
          <Link key={key} href={href} className={s.term} title={findTerm(slug)?.short}>
            {inner}
          </Link>
        );
      }
      if (href.startsWith('/')) {
        return (
          <Link key={key} href={href}>
            {inner}
          </Link>
        );
      }
      return (
        <a key={key} href={href} rel="noopener noreferrer">
          {inner}
        </a>
      );
    }
  }
}
