/**
 * Content outline of a pressed page (P2-04): real headings, copy, nav labels, item cards and
 * actions, with logos and brand images removed. Pure function over a small serializable DOM
 * snapshot, so it is unit-testable without a browser; capture.ts produces the snapshot in-page.
 *
 * Brand safety (section 32): every img, svg, picture, video and canvas is dropped, as is any
 * element whose class, id, alt, aria-label or src mentions logo, brand or wordmark. Image URLs
 * never enter the outline; the product name is text only.
 */
import type { OutlineAction, OutlineSection, PressOutline } from '@1press/taste/press/index';

/** One node of the in-page DOM snapshot. `t` is the lowercase tag, or "#text" for text. */
export interface SnapNode {
  t: string;
  /** Text content for "#text" nodes. */
  x?: string;
  id?: string;
  cls?: string;
  alt?: string;
  aria?: string;
  src?: string;
  role?: string;
  /** Font size and weight of the element. */
  fs?: number;
  fw?: number;
  /** True when the element paints its own opaque background (a filled button or card). */
  bg?: boolean;
  w?: number;
  h?: number;
  c?: SnapNode[];
}

export interface DomSnapshot {
  title: string;
  siteName: string | null;
  root: SnapNode;
}

const MEDIA_TAGS = new Set([
  'img',
  'svg',
  'picture',
  'video',
  'canvas',
  'iframe',
  'object',
  'embed',
  'audio',
  'source',
  'map',
  'math',
]);
const SKIP_TAGS = new Set(['script', 'style', 'noscript', 'template', 'head', 'meta', 'link']);
const BRAND = /logo|brand|wordmark/i;
const URL_IN_TEXT = /\b(?:https?:\/\/|www\.)\S+/gi;
const PRICE = /([$€£¥]\s?\d[\d,.]*|\d[\d,.]*\s?(?:USD|EUR|GBP)|\bfree\b)/i;

export const LIMITS = { heading: 120, body: 280, item: 160, label: 40, nav: 7, items: 6 };

export function isBrandOrMedia(n: SnapNode): boolean {
  if (MEDIA_TAGS.has(n.t) || SKIP_TAGS.has(n.t)) return true;
  return [n.id, n.cls, n.alt, n.aria, n.src].some((v) => typeof v === 'string' && BRAND.test(v));
}

/** Remove media, brand marks and empty text. Returns null when the node is dropped. */
export function prune(n: SnapNode): SnapNode | null {
  if (n.t === '#text') {
    const x = cleanText(n.x ?? '');
    return x ? { t: '#text', x } : null;
  }
  if (isBrandOrMedia(n)) return null;
  const c = (n.c ?? []).map(prune).filter((k): k is SnapNode => k !== null);
  const { src: _src, ...rest } = n;
  return { ...rest, c };
}

export function stripEmoji(s: string): string {
  return s
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}]|\u{FE0F}|\u{200D}|\u{20E3}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanText(s: string): string {
  return stripEmoji(s.replace(URL_IN_TEXT, '').replace(/\s+/g, ' ')).trim();
}

export function clip(s: string, n: number): string {
  if (s.length <= n) return s;
  const cut = s.slice(0, n - 1);
  const space = cut.lastIndexOf(' ');
  return (space > n * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:]+$/, '') + '…';
}

export function textOf(n: SnapNode): string {
  if (n.t === '#text') return n.x ?? '';
  const parts: string[] = [];
  for (const k of n.c ?? []) {
    const t = textOf(k);
    if (t) parts.push(t);
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function walk(
  n: SnapNode,
  visit: (n: SnapNode, parents: SnapNode[]) => boolean | void,
  parents: SnapNode[] = [],
) {
  if (visit(n, parents) === false) return;
  for (const k of n.c ?? []) walk(k, visit, [...parents, n]);
}

function findAll(n: SnapNode, pred: (n: SnapNode) => boolean, stopInside = false): SnapNode[] {
  const out: SnapNode[] = [];
  walk(n, (k) => {
    if (k !== n && pred(k)) {
      out.push(k);
      if (stopInside) return false;
    }
  });
  return out;
}

const first = (n: SnapNode, pred: (n: SnapNode) => boolean) => findAll(n, pred)[0] ?? null;
const elements = (n: SnapNode) => (n.c ?? []).filter((k) => k.t !== '#text');
const isAction = (n: SnapNode) =>
  n.t === 'a' || n.t === 'button' || n.role === 'button' || n.role === 'link';

function contains(container: SnapNode, target: SnapNode): boolean {
  let found = false;
  walk(container, (k) => {
    if (k === target) found = true;
    return !found;
  });
  return found;
}

/** Product name: og:site_name, then the title's first segment, then the first nav text. */
export function productName(snap: DomSnapshot, nav: string[]): string {
  const site = cleanText(snap.siteName ?? '');
  if (site) return clip(site, 40);
  const title = cleanText(snap.title ?? '')
    .split(/\s[|\-–—:·]\s/)[0]
    ?.trim();
  if (title) return clip(title, 40);
  return nav[0] ?? 'Your app';
}

function navLabels(header: SnapNode | null): string[] {
  if (!header) return [];
  const navNode = header.t === 'nav' ? header : (first(header, (k) => k.t === 'nav') ?? header);
  const labels: string[] = [];
  for (const a of findAll(navNode, isAction, true)) {
    if (a.bg) continue; // a filled header button is an action, not a nav label
    const label = cleanText(textOf(a));
    if (label && label.length <= 30 && !labels.includes(label)) labels.push(label);
  }
  return labels.slice(0, LIMITS.nav);
}

function prominence(n: SnapNode): number {
  return (n.bg ? 4 : 0) + ((n.fw ?? 400) >= 600 ? 1 : 0) + ((n.w ?? 0) * (n.h ?? 0)) / 20000;
}

function actionsOf(nodes: SnapNode[]): OutlineAction[] {
  const seen = new Map<string, SnapNode>();
  for (const a of nodes) {
    const label = clip(cleanText(textOf(a)), LIMITS.label);
    if (!label || label.length < 2 || seen.has(label)) continue;
    seen.set(label, a);
  }
  const list = [...seen.entries()].slice(0, 3);
  let primary = -1;
  let best = 0;
  list.forEach(([, n], i) => {
    const p = prominence(n);
    if (n.bg && p > best) {
      best = p;
      primary = i;
    }
  });
  return list.map(([label], i) => ({ label, primary: i === primary }));
}

/** Find the element whose children look like a row of cards (features, plans, steps). */
function itemContainer(section: SnapNode): SnapNode | null {
  let best: SnapNode | null = null;
  let bestCount = 1;
  walk(section, (k) => {
    const kids = elements(k);
    if (kids.length < 2) return;
    const cards = kids.filter((c) => {
      const titled = first(c, (d) => /^h[2-6]$/.test(d.t) || d.t === 'strong' || d.t === 'b');
      return titled !== null && textOf(c).length >= 3;
    });
    if (cards.length >= 2 && cards.length >= kids.length * 0.6 && cards.length > bestCount) {
      best = k;
      bestCount = cards.length;
    }
  });
  return best;
}

function cardOf(c: SnapNode): OutlineSection['items'][number] | null {
  const titleNode = first(c, (d) => /^h[2-6]$/.test(d.t) || d.t === 'strong' || d.t === 'b');
  const title = clip(cleanText(titleNode ? textOf(titleNode) : ''), 80);
  if (!title) return null;
  const texts: string[] = [];
  walk(c, (d) => {
    if (d === titleNode) return false;
    if (d.t === 'p' || d.t === 'li' || d.t === 'span' || d.t === 'small') {
      const tx = cleanText(textOf(d));
      if (tx && tx !== title && !texts.includes(tx)) texts.push(tx);
      return false;
    }
  });
  const price = texts.find((t) => PRICE.test(t) && t.length <= 40);
  const body = texts.filter((t) => t !== price);
  const item: OutlineSection['items'][number] = {
    title,
    body: clip(body.slice(0, 3).join(' '), LIMITS.item),
  };
  if (price) item.meta = price;
  return item;
}

function buildSection(node: SnapNode, index: number, isFooter: boolean): OutlineSection | null {
  const headingNode = first(node, (k) => /^h[1-3]$/.test(k.t));
  const heading = headingNode ? clip(cleanText(textOf(headingNode)), LIMITS.heading) || null : null;
  const navNodes = findAll(node, (k) => k.t === 'nav');
  const inNav = (k: SnapNode) => navNodes.some((nv) => contains(nv, k));

  if (isFooter) {
    const links = findAll(node, isAction, true)
      .map((a) => clip(cleanText(textOf(a)), 30))
      .filter((l, i, all) => l && all.indexOf(l) === i)
      .slice(0, 8);
    const small = findAll(node, (k) => k.t === 'p' || k.t === 'small', true)
      .map((p) => clip(cleanText(textOf(p)), LIMITS.body))
      .filter(Boolean)
      .slice(0, 2);
    return {
      kind: 'footer',
      heading: null,
      body: small,
      items: links.map((title) => ({ title, body: '' })),
      actions: [],
    };
  }

  const quoteNode = first(node, (k) => k.t === 'blockquote');
  const container = itemContainer(node);
  const items = container
    ? elements(container)
        .map(cardOf)
        .filter((i): i is NonNullable<typeof i> => i !== null)
        .slice(0, LIMITS.items)
    : [];
  const excluded = (k: SnapNode) =>
    (container !== null && contains(container, k)) ||
    (quoteNode !== null && contains(quoteNode, k)) ||
    inNav(k);

  const body = findAll(node, (k) => k.t === 'p' && !excluded(k), true)
    .map((p) => clip(cleanText(textOf(p)), LIMITS.body))
    .filter((p) => p && p !== heading)
    .slice(0, 3);

  const actionNodes = findAll(node, (k) => isAction(k) && !excluded(k), true);
  const actions = actionsOf(actionNodes);

  if (quoteNode) {
    const cite =
      first(quoteNode, (k) => k.t === 'cite' || k.t === 'footer' || k.t === 'figcaption') ??
      first(node, (k) => k.t === 'figcaption' || k.t === 'cite');
    const citeText = cite ? clip(cleanText(textOf(cite)).replace(/^[—–-]\s*/, ''), 80) : '';
    const quoteParas = findAll(quoteNode, (k) => k.t === 'p', true).map((p) =>
      cleanText(textOf(p)),
    );
    const quote = clip(
      (quoteParas.length
        ? quoteParas.join(' ')
        : cleanText(textOf(quoteNode)).replace(citeText, '')
      )
        .replace(/^["“]|["”]$/g, '')
        .trim(),
      LIMITS.body,
    );
    if (quote && items.length < 2) {
      return {
        kind: 'quote',
        heading,
        body: [quote],
        items: citeText ? [{ title: citeText, body: '' }] : [],
        actions,
      };
    }
  }

  const listNode = !container ? first(node, (k) => k.t === 'ul' || k.t === 'ol') : null;
  const listItems =
    listNode && !inNav(listNode)
      ? elements(listNode)
          .filter((li) => li.t === 'li')
          .map((li) => clip(cleanText(textOf(li)), LIMITS.item))
          .filter(Boolean)
          .slice(0, 8)
      : [];

  const hasForm = first(node, (k) => k.t === 'form' || k.t === 'input') !== null;
  const isPricing = items.length >= 2 && items.filter((i) => i.meta).length >= 2;
  let kind: OutlineSection['kind'];
  if (headingNode?.t === 'h1' || (index === 0 && heading && actions.length > 0)) kind = 'hero';
  else if (isPricing) kind = 'pricing';
  else if (items.length >= 2) kind = 'features';
  else if (listItems.length >= 3) kind = 'list';
  else if (hasForm) kind = 'form';
  else if (actions.length > 0 && body.join(' ').length < 200) kind = 'cta';
  else kind = 'content';

  const sectionItems = kind === 'list' ? listItems.map((title) => ({ title, body: '' })) : items;
  if (!heading && body.length === 0 && sectionItems.length === 0 && actions.length === 0)
    return null;
  return { kind, heading, body, items: sectionItems, actions };
}

/** Section roots: <section>/<article> blocks outside header and footer, else main's children. */
function sectionRoots(root: SnapNode): {
  header: SnapNode | null;
  footer: SnapNode | null;
  blocks: SnapNode[];
} {
  const header = first(root, (k) => k.t === 'header') ?? first(root, (k) => k.t === 'nav');
  const footers = findAll(root, (k) => k.t === 'footer', true);
  const footer = footers[footers.length - 1] ?? null;
  const blocks: SnapNode[] = [];
  if (header && first(header, (k) => k.t === 'h1')) blocks.push(header);
  walk(root, (k) => {
    if (k === root) return;
    if (k === header || k === footer || k.t === 'nav' || k.t === 'footer') return false;
    if (k.t === 'section' || k.t === 'article') {
      blocks.push(k);
      return false;
    }
  });
  if (blocks.length === 0) {
    let container = first(root, (k) => k.t === 'main') ?? root;
    while (elements(container).filter((k) => k !== header && k !== footer).length === 1) {
      container = elements(container).find((k) => k !== header && k !== footer)!;
    }
    for (const k of elements(container)) {
      if (k === header || k === footer || k.t === 'nav' || k.t === 'header' || k.t === 'footer')
        continue;
      if (textOf(k).length > 0) blocks.push(k);
    }
  }
  return { header, footer, blocks };
}

export function extractOutline(snap: DomSnapshot): PressOutline {
  const root = prune(snap.root) ?? { t: 'body', c: [] };
  const { header, footer, blocks } = sectionRoots(root);
  const nav = navLabels(header);
  const sections: OutlineSection[] = [];
  blocks.forEach((b, i) => {
    const target = b === header ? { ...b, c: (b.c ?? []).filter((k) => k.t !== 'nav') } : b;
    const s = buildSection(target, i, false);
    if (s) sections.push(s);
  });
  // Keep the first hero only; later h1-led blocks read as content.
  let heroSeen = false;
  for (const s of sections) {
    if (s.kind === 'hero') {
      if (heroSeen) s.kind = 'content';
      heroSeen = true;
    }
  }
  if (footer) {
    const f = buildSection(footer, sections.length, true);
    if (f) sections.push(f);
  }
  const name = productName(snap, nav);
  if (sections.length === 0) {
    sections.push({ kind: 'hero', heading: name, body: [], items: [], actions: [] });
  }
  return { name, nav, sections: sections.slice(0, 12) };
}

/** Honest placeholder outline for screenshot presses without vision (P2-05). */
export function placeholderOutline(name = 'Your app'): PressOutline {
  return {
    name,
    nav: ['Overview', 'Features', 'Pricing'],
    sections: [
      {
        kind: 'hero',
        heading: 'Your headline goes here',
        body: [
          'Placeholder copy: this reprint was made from a screenshot without reading its text, so it shows the chosen taste on sample content.',
        ],
        items: [],
        actions: [
          { label: 'Primary action', primary: true },
          { label: 'Secondary action', primary: false },
        ],
      },
      {
        kind: 'features',
        heading: 'Three things your product does well',
        body: [],
        items: [
          { title: 'First feature', body: 'One sentence on what it does and why it matters.' },
          { title: 'Second feature', body: 'One sentence on what it does and why it matters.' },
          { title: 'Third feature', body: 'One sentence on what it does and why it matters.' },
        ],
        actions: [],
      },
      { kind: 'footer', heading: null, body: [], items: [], actions: [] },
    ],
  };
}
