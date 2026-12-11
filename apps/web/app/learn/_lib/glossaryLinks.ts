import type { MdBlock, MdInline } from '@1press/tools/learn/client';

/** The glossary slug a site link points at ("/glossary/contrast" -> "contrast"), or null. */
export function glossarySlugFromHref(href: string): string | null {
  const m = /^\/glossary\/([a-z0-9-]+)\/?(?:[?#].*)?$/.exec(href);
  return m ? (m[1] as string) : null;
}

function collectInline(nodes: readonly MdInline[], out: Set<string>): void {
  for (const n of nodes) {
    if (n.type === 'link') {
      const slug = glossarySlugFromHref(n.href);
      if (slug) out.add(slug);
    }
    if (n.type === 'strong' || n.type === 'em' || n.type === 'link') collectInline(n.children, out);
  }
}

/**
 * Glossary slugs a lesson already links by hand ([term](/glossary/slug)). Seeding the page's
 * alreadyLinked set with these keeps auto-linking from adding a second link to the same term.
 */
export function explicitGlossarySlugs(blocks: readonly MdBlock[]): Set<string> {
  const out = new Set<string>();
  for (const b of blocks) {
    if (b.type === 'heading' || b.type === 'paragraph' || b.type === 'quote')
      collectInline(b.children, out);
    else if (b.type === 'list') b.items.forEach((item) => collectInline(item, out));
  }
  return out;
}
