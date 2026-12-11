/**
 * Curator intros for SEO hubs (section 25, P5-08). A curator writes
 * apps/web/content/hubs/<kind>/<slug>.md in the weekly markdown subset; it must embed at least
 * 3 annotated library screens (`![why it works](screen:<uuid>)`). Without a valid file the hub
 * shows no intro: intros are never generated. Guide: docs/HUB_INTROS.md.
 */
import { embeddedScreenIds, parseMarkdown, type Block } from '@1press/community/markdown';

export const INTRO_KINDS = ['examples', 'ui-elements', 'flows'] as const;
export type IntroKind = (typeof INTRO_KINDS)[number];
export const MIN_EXAMPLES = 3;

export interface ParsedIntro {
  author: string | null;
  blocks: Block[];
  screenIds: string[];
}

/** Parse an intro file: optional `author: Name` first line, then markdown. Null when invalid. */
export function parseIntro(text: string): ParsedIntro | null {
  let body = text.replace(/\r\n/g, '\n').trim();
  let author: string | null = null;
  const m = /^author:\s*(.+)\n/i.exec(body);
  if (m) {
    author = m[1]!.trim();
    body = body.slice(m[0].length).trim();
  }
  if (!body) return null;
  const blocks = parseMarkdown(body);
  const screenIds = embeddedScreenIds(blocks);
  return screenIds.length >= MIN_EXAMPLES ? { author, blocks, screenIds } : null;
}

export function introPath(kind: IntroKind, slug: string): string | null {
  if (!INTRO_KINDS.includes(kind) || !/^[a-z0-9-]{1,60}$/.test(slug)) return null;
  return `${kind}/${slug}.md`;
}
