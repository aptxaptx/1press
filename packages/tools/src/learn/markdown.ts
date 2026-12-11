/**
 * A small Markdown parser for 1press lessons (CLAUDE.md section 17).
 *
 * Lessons are Markdown with a frontmatter block and three custom fenced blocks (do, dont, quiz).
 * We parse into a typed AST instead of using MDX: no build config, no HTML passthrough, and the
 * content can be linted. Every raw character is treated as text; renderers escape everything.
 *
 * Supported body syntax: ## and ### headings, paragraphs, "- " and "1. " lists, "> " quotes,
 * **bold**, *italic*, `code`, [links](/path), backslash escapes, and the fenced blocks.
 */

export type MdInline =
  | { type: 'text'; value: string }
  | { type: 'strong'; children: MdInline[] }
  | { type: 'em'; children: MdInline[] }
  | { type: 'code'; value: string }
  | { type: 'link'; href: string; children: MdInline[] };

export interface QuizOption {
  text: string;
  correct: boolean;
}

export interface QuizBlock {
  type: 'quiz';
  question: string;
  options: QuizOption[];
  why: string;
}

export interface ExampleBlock {
  type: 'do' | 'dont';
  caption: string;
  text: string;
}

export type MdBlock =
  | { type: 'heading'; level: 2 | 3; children: MdInline[] }
  | { type: 'paragraph'; children: MdInline[] }
  | { type: 'list'; ordered: boolean; items: MdInline[][] }
  | { type: 'quote'; children: MdInline[] }
  | ExampleBlock
  | QuizBlock;

export interface MdDocument {
  frontmatter: Record<string, string>;
  blocks: MdBlock[];
  /** Problems found while parsing, with line numbers. Empty when the document is well formed. */
  errors: string[];
}

const ESCAPABLE = /[\\`*_[\]()#>!-]/;

function pushText(out: MdInline[], value: string): void {
  if (!value) return;
  const last = out[out.length - 1];
  if (last && last.type === 'text') last.value += value;
  else out.push({ type: 'text', value });
}

/** Find the closing single "*" for an em span, skipping "**" pairs. */
function findEmEnd(src: string, from: number): number {
  for (let j = from; j < src.length; j++) {
    if (src[j] === '\\') {
      j++;
      continue;
    }
    if (src[j] === '*') {
      if (src[j + 1] === '*') {
        j++;
        continue;
      }
      return j;
    }
  }
  return -1;
}

/** Parse inline Markdown into nodes. Unmatched markers stay as literal text. */
export function parseInline(src: string): MdInline[] {
  const out: MdInline[] = [];
  let buf = '';
  const flush = (): void => {
    pushText(out, buf);
    buf = '';
  };
  let i = 0;
  while (i < src.length) {
    const ch = src[i] as string;
    const next = src[i + 1];
    if (ch === '\\' && next !== undefined && ESCAPABLE.test(next)) {
      buf += next;
      i += 2;
      continue;
    }
    if (ch === '`') {
      const end = src.indexOf('`', i + 1);
      if (end > i + 1) {
        flush();
        out.push({ type: 'code', value: src.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if (ch === '*' && next === '*') {
      const end = src.indexOf('**', i + 2);
      if (end > i + 2) {
        flush();
        out.push({ type: 'strong', children: parseInline(src.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }
    if (ch === '*' && next !== undefined && next !== ' ' && next !== '*') {
      const end = findEmEnd(src, i + 1);
      if (end > i + 1 && src[end - 1] !== ' ') {
        flush();
        out.push({ type: 'em', children: parseInline(src.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }
    if (ch === '[') {
      const close = src.indexOf('](', i + 1);
      const endParen = close > i ? src.indexOf(')', close + 2) : -1;
      if (close > i + 1 && endParen > close + 2) {
        const href = src.slice(close + 2, endParen).trim();
        if (!/\s/.test(href)) {
          flush();
          out.push({ type: 'link', href, children: parseInline(src.slice(i + 1, close)) });
          i = endParen + 1;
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

/** Plain text of inline nodes, with all formatting removed. */
export function renderInlineText(nodes: readonly MdInline[]): string {
  let s = '';
  for (const n of nodes) {
    if (n.type === 'text' || n.type === 'code') s += n.value;
    else s += renderInlineText(n.children);
  }
  return s;
}

/** Plain text of one block (headings, paragraphs, list items, examples and quizzes). */
export function blockText(block: MdBlock): string {
  switch (block.type) {
    case 'heading':
    case 'paragraph':
    case 'quote':
      return renderInlineText(block.children);
    case 'list':
      return block.items.map((item) => renderInlineText(item)).join('\n');
    case 'do':
    case 'dont':
      return `${block.caption}\n${block.text}`;
    case 'quiz':
      return [block.question, ...block.options.map((o) => o.text), block.why].join('\n');
  }
}

function parseFrontmatter(
  lines: string[],
  errors: string[],
): { data: Record<string, string>; bodyStart: number } {
  const data: Record<string, string> = {};
  if (lines[0]?.trim() !== '---') return { data, bodyStart: 0 };
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i] as string;
    if (line.trim() === '---') return { data, bodyStart: i + 1 };
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const m = /^([A-Za-z][\w-]*)\s*:\s*(.*)$/.exec(line);
    if (!m) {
      errors.push(`line ${i + 1}: frontmatter line is not "key: value"`);
      continue;
    }
    data[m[1] as string] = (m[2] as string).trim();
  }
  errors.push('frontmatter is not closed with ---');
  return { data, bodyStart: lines.length };
}

function parseExample(
  kind: 'do' | 'dont',
  body: string[],
  startLine: number,
  errors: string[],
): ExampleBlock {
  const fields: Record<string, string> = {};
  let current: string | null = null;
  body.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) return;
    const m = /^(caption|text)\s*:\s*(.*)$/.exec(line);
    if (m) {
      current = m[1] as string;
      fields[current] = (m[2] as string).trim();
    } else if (current) {
      fields[current] = `${fields[current] ?? ''} ${line}`.trim();
    } else {
      errors.push(
        `line ${startLine + idx + 1}: ${kind} block lines must start with "caption:" or "text:"`,
      );
    }
  });
  if (!fields.text) errors.push(`line ${startLine}: ${kind} block needs "text:"`);
  return { type: kind, caption: fields.caption ?? '', text: fields.text ?? '' };
}

function parseQuiz(body: string[], startLine: number, errors: string[]): QuizBlock {
  let question = '';
  let why = '';
  const options: QuizOption[] = [];
  let current: 'q' | 'why' | 'option' | null = null;
  body.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) return;
    const opt = /^[-*]\s+\[( |x|X)\]\s+(.*)$/.exec(line);
    const q = /^q\s*:\s*(.*)$/.exec(line);
    const w = /^why\s*:\s*(.*)$/.exec(line);
    if (opt) {
      options.push({ text: (opt[2] as string).trim(), correct: opt[1] !== ' ' });
      current = 'option';
    } else if (q) {
      question = (q[1] as string).trim();
      current = 'q';
    } else if (w) {
      why = (w[1] as string).trim();
      current = 'why';
    } else if (current === 'q') {
      question = `${question} ${line}`;
    } else if (current === 'why') {
      why = `${why} ${line}`;
    } else if (current === 'option') {
      const last = options[options.length - 1];
      if (last) last.text = `${last.text} ${line}`;
    } else {
      errors.push(
        `line ${startLine + idx + 1}: quiz lines must be "q:", "- [ ]", "- [x]" or "why:"`,
      );
    }
  });
  if (!question) errors.push(`line ${startLine}: quiz needs "q:"`);
  if (options.length < 2) errors.push(`line ${startLine}: quiz needs at least two options`);
  return { type: 'quiz', question, options, why };
}

const UL = /^[-*]\s+(.*)$/;
const OL = /^\d+[.)]\s+(.*)$/;

/** Parse a whole lesson source (frontmatter plus body). Never throws; problems go to `errors`. */
export function parseMarkdown(source: string): MdDocument {
  const errors: string[] = [];
  const lines = source
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  const { data, bodyStart } = parseFrontmatter(lines, errors);
  const blocks: MdBlock[] = [];

  let para: string[] = [];
  let quote: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flush = (): void => {
    if (para.length) blocks.push({ type: 'paragraph', children: parseInline(para.join(' ')) });
    if (quote.length) blocks.push({ type: 'quote', children: parseInline(quote.join(' ')) });
    if (list)
      blocks.push({
        type: 'list',
        ordered: list.ordered,
        items: list.items.map((t) => parseInline(t)),
      });
    para = [];
    quote = [];
    list = null;
  };

  let i = bodyStart;
  while (i < lines.length) {
    const raw = lines[i] as string;
    const line = raw.trim();
    const lineNo = i + 1;

    const fence = /^```\s*([\w-]*)\s*$/.exec(line);
    if (fence) {
      flush();
      const lang = (fence[1] as string).toLowerCase();
      const body: string[] = [];
      i++;
      while (i < lines.length && (lines[i] as string).trim() !== '```') {
        body.push(lines[i] as string);
        i++;
      }
      if (i >= lines.length) errors.push(`line ${lineNo}: fenced block is not closed`);
      i++;
      if (lang === 'do' || lang === 'dont') blocks.push(parseExample(lang, body, lineNo, errors));
      else if (lang === 'quiz') blocks.push(parseQuiz(body, lineNo, errors));
      else
        errors.push(
          `line ${lineNo}: unknown fenced block "${lang || '(none)'}"; use do, dont or quiz`,
        );
      continue;
    }

    if (!line) {
      flush();
      i++;
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      const level = (heading[1] as string).length;
      if (level === 2 || level === 3) {
        blocks.push({
          type: 'heading',
          level,
          children: parseInline((heading[2] as string).trim()),
        });
      } else {
        errors.push(
          `line ${lineNo}: only ## and ### headings are allowed (the title comes from frontmatter)`,
        );
        blocks.push({
          type: 'heading',
          level: level < 2 ? 2 : 3,
          children: parseInline((heading[2] as string).trim()),
        });
      }
      i++;
      continue;
    }

    if (line.startsWith('>')) {
      if (para.length || list) flush();
      quote.push(line.replace(/^>\s?/, ''));
      i++;
      continue;
    }

    const ul = UL.exec(line);
    const ol = ul ? null : OL.exec(line);
    if (ul || ol) {
      const ordered = Boolean(ol);
      const current = list as { ordered: boolean; items: string[] } | null;
      if (!current || current.ordered !== ordered) {
        flush();
        list = { ordered, items: [] };
      }
      (list as unknown as { items: string[] }).items.push(
        ((ul ?? ol) as RegExpExecArray)[1] as string,
      );
      i++;
      continue;
    }

    // Indented continuation of a list item.
    const openList = list as { ordered: boolean; items: string[] } | null;
    if (openList && /^\s+/.test(raw)) {
      const lastIdx = openList.items.length - 1;
      openList.items[lastIdx] = `${openList.items[lastIdx] ?? ''} ${line}`;
      i++;
      continue;
    }

    if (quote.length || list) flush();
    para.push(line);
    i++;
  }
  flush();
  return { frontmatter: data, blocks, errors };
}

/** Split a comma separated frontmatter value into trimmed, non-empty items. */
export function frontmatterList(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escape text for HTML. Lessons never pass raw HTML through. */
export function escapeLessonHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c] ?? c);
}

/** Only site paths, anchors, http(s) and mailto links are rendered as links. */
export function safeLessonHref(href: string): string | null {
  if (/^\/(?!\/)/.test(href) || href.startsWith('#')) return href;
  if (/^https?:\/\/[^\s]+$/i.test(href) || /^mailto:[^\s]+$/i.test(href)) return href;
  return null;
}

/** Render inline nodes to escaped HTML (used for feeds, emails and tests; the web app renders with React). */
export function renderInlineHtml(nodes: readonly MdInline[]): string {
  return nodes
    .map((n) => {
      switch (n.type) {
        case 'text':
          return escapeLessonHtml(n.value);
        case 'code':
          return `<code>${escapeLessonHtml(n.value)}</code>`;
        case 'strong':
          return `<strong>${renderInlineHtml(n.children)}</strong>`;
        case 'em':
          return `<em>${renderInlineHtml(n.children)}</em>`;
        case 'link': {
          const href = safeLessonHref(n.href);
          const inner = renderInlineHtml(n.children);
          return href ? `<a href="${escapeLessonHtml(href)}">${inner}</a>` : inner;
        }
      }
    })
    .join('');
}

/** Render blocks to escaped HTML. Quizzes render as a question with a plain option list. */
export function renderLessonHtml(blocks: readonly MdBlock[]): string {
  return blocks
    .map((b) => {
      switch (b.type) {
        case 'heading':
          return `<h${b.level}>${renderInlineHtml(b.children)}</h${b.level}>`;
        case 'paragraph':
          return `<p>${renderInlineHtml(b.children)}</p>`;
        case 'quote':
          return `<blockquote><p>${renderInlineHtml(b.children)}</p></blockquote>`;
        case 'list': {
          const tag = b.ordered ? 'ol' : 'ul';
          return `<${tag}>${b.items.map((it) => `<li>${renderInlineHtml(it)}</li>`).join('')}</${tag}>`;
        }
        case 'do':
        case 'dont':
          return `<figure data-kind="${b.type}"><figcaption>${escapeLessonHtml(b.caption)}</figcaption><p>${escapeLessonHtml(b.text)}</p></figure>`;
        case 'quiz':
          return `<section data-kind="quiz"><p>${escapeLessonHtml(b.question)}</p><ul>${b.options
            .map((o) => `<li>${escapeLessonHtml(o.text)}</li>`)
            .join('')}</ul></section>`;
      }
    })
    .join('\n');
}
