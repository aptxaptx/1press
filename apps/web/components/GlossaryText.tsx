import Link from 'next/link';
import { Fragment } from 'react';
import { findTerm, linkGlossary } from '@1press/tools/learn/client';
import s from './GlossaryText.module.css';

/**
 * Text with glossary terms linked to /glossary/<slug>. Pass one `linked` Set per page so each
 * term is linked once per page (section 17). Server component: adds no client JavaScript.
 */
export function GlossaryText({ text, linked }: { text: string; linked: Set<string> }) {
  return linkGlossary(text, { alreadyLinked: linked }).map((seg, i) =>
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
