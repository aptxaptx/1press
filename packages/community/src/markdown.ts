/**
 * A tiny, safe markdown subset for weekly breakdowns (P9-06). It parses to a small AST that the
 * web app renders with React (which escapes text); `markdownToHtml` is an escaped string renderer
 * for tests and plain HTML contexts. Supported:
 *   paragraphs (blank-line separated), `## ` and `### ` headings, `- ` / `* ` and `1. ` lists,
 *   `[text](url)` links (http, https, mailto or site-relative), `**bold**`, `` `code` ``,
 *   and image embeds on their own line: `![alt](screen:<uuid>)` for library screens or
 *   `![alt](/media/...)` for site-relative images.
 * Anything else is plain text. Raw HTML is never interpreted.
 */

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'strong'; v: string }
  | { t: 'code'; v: string }
  | { t: 'link'; v: string; href: string };

export type ImageSource = { kind: 'screen'; id: string } | { kind: 'path'; path: string };

export type Block =
  | { t: 'p'; c: Inline[] }
  | { t: 'h'; level: 2 | 3; c: Inline[] }
  | { t: 'ul' | 'ol'; items: Inline[][] }
  | { t: 'img'; alt: string; src: ImageSource };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Returns a safe href or null: http(s), mailto, or a site-relative path (never `//host`). */
export function safeHref(raw: string): string | null {
  const href = raw.trim();
  if (!href || /[\s<>"'`]/.test(href)) return null;
  if (href.startsWith('/') && !href.startsWith('//') && !href.startsWith('/\\')) return href;
  if (href.startsWith('#')) return href;
  try {
    const u = new URL(href);
    if (u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:')
      return u.href;
  } catch {
    return null;
  }
  return null;
}

function imageSource(raw: string): ImageSource | null {
  const src = raw.trim();
  if (src.startsWith('screen:')) {
    const id = src.slice('screen:'.length);
    return UUID.test(id) ? { kind: 'screen', id: id.toLowerCase() } : null;
  }
  if (/^\/media\/[A-Za-z0-9._\-/]+$/.test(src) && !src.includes('..'))
    return { kind: 'path', path: src };
  return null;
}

/** Parse inline syntax. Unknown or unsafe syntax stays as literal text. */
export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let buf = '';
  const flush = () => {
    if (buf) out.push({ t: 'text', v: buf });
    buf = '';
  };
  let i = 0;
  while (i < src.length) {
    const ch = src[i]!;
    if (ch === '`') {
      const end = src.indexOf('`', i + 1);
      if (end > i + 1) {
        flush();
        out.push({ t: 'code', v: src.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if (ch === '*' && src[i + 1] === '*') {
      const end = src.indexOf('**', i + 2);
      if (end > i + 2) {
        flush();
        out.push({ t: 'strong', v: src.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }
    if (ch === '[') {
      const close = src.indexOf('](', i + 1);
      const end = close > i ? src.indexOf(')', close + 2) : -1;
      if (close > i + 1 && end > close + 2) {
        const href = safeHref(src.slice(close + 2, end));
        if (href) {
          flush();
          out.push({ t: 'link', v: src.slice(i + 1, close), href });
          i = end + 1;
          continue;
        }
      }
    }
    buf += ch;
    i++;
  }
  flush();
  return out;
}

const UL = /^\s*[-*]\s+(.*)$/;
const OL = /^\s*\d+[.)]\s+(.*)$/;
const IMG = /^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/;

/** Parse the supported subset into blocks. Input length is capped to keep work bounded. */
export function parseMarkdown(text: string, maxLength = 50_000): Block[] {
  const lines = text.slice(0, maxLength).replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { t: 'ul' | 'ol'; items: Inline[][] } | null = null;
  const endPara = () => {
    if (para.length) blocks.push({ t: 'p', c: parseInline(para.join(' ')) });
    para = [];
  };
  const endList = () => {
    if (list) blocks.push(list);
    list = null;
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      endPara();
      endList();
      continue;
    }
    const h = /^(#{2,3})\s+(.+)$/.exec(line.trim());
    if (h) {
      endPara();
      endList();
      blocks.push({ t: 'h', level: h[1]!.length as 2 | 3, c: parseInline(h[2]!.trim()) });
      continue;
    }
    const img = IMG.exec(line.trim());
    if (img) {
      const src = imageSource(img[2]!);
      if (src) {
        endPara();
        endList();
        blocks.push({ t: 'img', alt: img[1]!.trim(), src });
        continue;
      }
    }
    const ul = UL.exec(line);
    const ol = ul ? null : OL.exec(line);
    if (ul || ol) {
      endPara();
      const kind = ul ? 'ul' : 'ol';
      const current = list as { t: 'ul' | 'ol'; items: Inline[][] } | null;
      if (!current || current.t !== kind) {
        endList();
        list = { t: kind, items: [] };
      }
      list!.items.push(parseInline((ul ?? ol)![1]!.trim()));
      continue;
    }
    endList();
    para.push(line.trim());
  }
  endPara();
  endList();
  return blocks;
}

/** Screen ids embedded in the text, so the page can load them in one query. */
export function embeddedScreenIds(blocks: readonly Block[]): string[] {
  const ids = new Set<string>();
  for (const b of blocks) if (b.t === 'img' && b.src.kind === 'screen') ids.add(b.src.id);
  return [...ids];
}

const ESC: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
export function esc(v: string): string {
  return v.replace(/[&<>"']/g, (c) => ESC[c]!);
}

function inlineHtml(c: readonly Inline[]): string {
  return c
    .map((n) => {
      if (n.t === 'text') return esc(n.v);
      if (n.t === 'strong') return `<strong>${esc(n.v)}</strong>`;
      if (n.t === 'code') return `<code>${esc(n.v)}</code>`;
      return `<a href="${esc(n.href)}">${esc(n.v)}</a>`;
    })
    .join('');
}

/** Escaped HTML. Screen embeds resolve through `screenUrl`; unresolved ones are dropped. */
export function markdownToHtml(
  blocks: readonly Block[],
  screenUrl: (id: string) => string | null = () => null,
): string {
  return blocks
    .map((b) => {
      if (b.t === 'p') return `<p>${inlineHtml(b.c)}</p>`;
      if (b.t === 'h') return `<h${b.level}>${inlineHtml(b.c)}</h${b.level}>`;
      if (b.t === 'img') {
        const src = b.src.kind === 'screen' ? screenUrl(b.src.id) : b.src.path;
        return src ? `<img src="${esc(src)}" alt="${esc(b.alt)}">` : '';
      }
      return `<${b.t}>${b.items.map((i) => `<li>${inlineHtml(i)}</li>`).join('')}</${b.t}>`;
    })
    .filter(Boolean)
    .join('\n');
}

/** Plain text for excerpts and meta descriptions. */
export function markdownToText(blocks: readonly Block[]): string {
  const inl = (c: readonly Inline[]) => c.map((n) => n.v).join('');
  return blocks
    .map((b) => {
      if (b.t === 'p' || b.t === 'h') return inl(b.c);
      if (b.t === 'img') return '';
      return b.items.map(inl).join('; ');
    })
    .filter(Boolean)
    .join('\n\n');
}

/** First paragraph as plain text, cut at a word boundary. */
export function excerpt(text: string, max = 200): string {
  const first = parseMarkdown(text).find((b) => b.t === 'p');
  const t = first ? markdownToText([first]) : '';
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  return `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,.;:]+$/, '')}…`;
}
