/**
 * Reprint generation (P2-04): the pressed page's real content (outline) set in the chosen
 * taste. The template renderer is deterministic and needs no model; when ANTHROPIC_API_KEY is
 * set and the budget allows, Claude writes the HTML instead and we sanitize it, falling back to
 * the template on any error. Either way: no images, no logos (the name is a text wordmark), no
 * external assets, and a fixed "inspired by" label.
 */
import type { Sql } from '@1press/db';
import type { OutlineAction, OutlineSection, PressOutline, Taste } from '@1press/taste/press/index';
import { callClaude, MODELS } from './ai';

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const e = escapeHtml;

export function reprintLabel(taste: Taste): string {
  return `Reprint inspired by ${taste.inspiredBy.name}. Not affiliated. Pressed on 1press.com`;
}

/** CSS font-family stacks come from our own token sets; still strip anything that could break out. */
function cssSafe(v: string): string {
  return v.replace(/[<>{};\\]/g, '');
}

export function tasteCss(taste: Taste): string {
  const t = taste.tokens;
  const p = t.color[t.scheme];
  const s = [...t.type.scale].sort((a, b) => a - b);
  const at = (i: number) => s[Math.max(0, Math.min(s.length - 1, i))]!;
  const small = at(0);
  const body = Math.max(15, at(1));
  const h3 = Math.max(body + 2, at(2));
  const h2 = at(s.length - 2);
  const h1 = at(s.length - 1);
  const section = t.space.section;
  const gap = t.space.gap;
  const radius = t.radius.control;
  const card = t.radius.card;
  const btnRadius = t.radius.pill ? 999 : radius;
  const ease = cssSafe(t.motion.easing);
  return `
:root {
  color-scheme: ${t.scheme};
  --canvas: ${p.canvas}; --surface: ${p.surface}; --ink: ${p.ink}; --muted: ${p.muted};
  --line: ${p.line}; --accent: ${p.accent}; --on-accent: ${p.onAccent}; --accent-soft: ${p.accentSoft};
  --font-head: ${cssSafe(t.type.head.family)}; --font-body: ${cssSafe(t.type.body.family)};
  --w-head: ${t.type.head.weight}; --w-body: ${t.type.body.weight};
  --track-head: ${t.type.head.tracking}em; --track-body: ${t.type.body.tracking}em;
  --fs-small: ${small}px; --fs-body: ${body}px; --fs-h3: ${h3}px; --fs-h2: ${h2}px; --fs-h1: ${h1}px;
  --lh-body: ${t.type.leading.body}; --lh-head: ${t.type.leading.head};
  --section: ${section}px; --gap: ${gap}px; --radius: ${radius}px; --card: ${card}px; --btn-radius: ${btnRadius}px;
  --shadow: ${cssSafe(t.shadow.float)}; --dur: ${t.motion.duration}ms; --ease: ${ease};
}
*, *::before, *::after { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0; background: var(--canvas); color: var(--ink);
  font-family: var(--font-body); font-weight: var(--w-body); font-size: var(--fs-body);
  line-height: var(--lh-body); letter-spacing: var(--track-body);
  -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility;
}
h1, h2, h3 { font-family: var(--font-head); font-weight: var(--w-head); letter-spacing: var(--track-head); line-height: var(--lh-head); margin: 0; text-wrap: balance; }
h1 { font-size: clamp(${Math.round(h2)}px, 5.2vw, var(--fs-h1)); }
h2 { font-size: clamp(${Math.round(h3 + 2)}px, 3.4vw, var(--fs-h2)); }
h3 { font-size: var(--fs-h3); }
p { margin: 0; text-wrap: pretty; }
a { color: inherit; }
ul { list-style: none; margin: 0; padding: 0; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; border-radius: 4px; }
.skip { position: absolute; left: -9999px; top: 8px; }
.skip:focus { left: 16px; background: var(--surface); padding: 8px 12px; z-index: 10; }
.wrap { max-width: 1160px; margin: 0 auto; padding: 0 32px; }
.narrow { max-width: 760px; margin: 0; }
.top { border-bottom: 1px solid var(--line); }
.bar { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); min-height: 64px; }
.wordmark { font-family: var(--font-head); font-weight: var(--w-head); font-size: var(--fs-h3); letter-spacing: var(--track-head); text-decoration: none; }
.top nav ul { display: flex; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
.top nav a { display: inline-flex; align-items: center; min-height: 44px; padding: 0 12px; color: var(--muted); text-decoration: none; font-size: var(--fs-small); border-radius: var(--radius); transition: color var(--dur) var(--ease); }
.top nav a:hover { color: var(--ink); }
section { padding: var(--section) 0; }
section + section { border-top: 1px solid var(--line); }
.hero { padding: calc(var(--section) * 1.25) 0 var(--section); }
.hero h1 { max-width: 18ch; }
.lead { margin-top: calc(var(--gap) * 1.5); font-size: calc(var(--fs-body) * 1.15); color: var(--muted); max-width: 58ch; }
.copy p { color: var(--muted); max-width: 62ch; }
.copy p + p { margin-top: 12px; }
.head { max-width: 680px; margin-bottom: calc(var(--gap) * 2.5); }
.head p { margin-top: 12px; color: var(--muted); }
.actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: calc(var(--gap) * 2); }
.btn { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 0 20px; border-radius: var(--btn-radius); font-weight: 600; font-size: var(--fs-body); text-decoration: none; border: 1px solid var(--line); background: var(--surface); color: var(--ink); transition: background var(--dur) var(--ease), border-color var(--dur) var(--ease); }
.btn:hover { border-color: var(--muted); }
.btn.primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.btn.primary:hover { filter: brightness(1.06); }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--gap); }
.card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--card); padding: calc(var(--gap) * 1.5); }
.card h3 { font-size: var(--fs-h3); }
.card p { margin-top: 8px; color: var(--muted); }
.price { font-family: var(--font-head); font-size: var(--fs-h2); font-weight: var(--w-head); letter-spacing: var(--track-head); line-height: 1.1; margin-top: 12px; color: var(--ink); }
.pricing .card p.note { margin-top: 12px; }
.rows li { padding: 16px 0; border-top: 1px solid var(--line); display: flex; gap: 12px; }
.rows li::before { content: ''; flex: none; width: 6px; height: 6px; margin-top: 0.6em; border-radius: 50%; background: var(--accent); }
.quote { margin: 0; max-width: 820px; }
.quote blockquote { margin: 0; font-family: var(--font-head); font-size: var(--fs-h2); line-height: 1.25; letter-spacing: var(--track-head); font-weight: var(--w-head); }
.quote figcaption { margin-top: calc(var(--gap) * 1.5); color: var(--muted); font-size: var(--fs-small); }
.cta { background: var(--surface); }
.cta .wrap { text-align: center; }
.cta h2 { max-width: 22ch; margin: 0 auto; }
.cta p { margin: 12px auto 0; color: var(--muted); max-width: 56ch; }
.cta .actions { justify-content: center; }
.foot { border-top: 1px solid var(--line); padding: calc(var(--gap) * 3) 0 calc(var(--gap) * 5); color: var(--muted); font-size: var(--fs-small); }
.foot .wrap { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--gap); }
.foot ul { display: flex; flex-wrap: wrap; gap: 4px 16px; }
.foot a { display: inline-flex; align-items: center; min-height: 44px; text-decoration: none; }
.foot .wordmark { font-size: var(--fs-body); color: var(--ink); }
.label { position: fixed; right: 16px; bottom: 16px; margin: 0; padding: 6px 12px; font-size: 12px; line-height: 1.4; color: var(--muted); background: var(--surface); border: 1px solid var(--line); border-radius: 999px; box-shadow: var(--shadow); }
@media (max-width: 640px) {
  .wrap { padding: 0 20px; }
  section { padding: calc(var(--section) * 0.6) 0; }
  .hero { padding: calc(var(--section) * 0.7) 0 calc(var(--section) * 0.6); }
  .top nav { display: none; }
  .label { left: 12px; right: 12px; bottom: 12px; border-radius: 12px; text-align: center; }
}
@media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
`.trim();
}

interface RenderState {
  primaryUsed: boolean;
  lastCtaIndex: number;
}

function renderActions(
  actions: OutlineAction[],
  allowPrimary: boolean,
  state: RenderState,
): string {
  if (actions.length === 0) return '';
  let primaryIdx = allowPrimary ? actions.findIndex((a) => a.primary) : -1;
  if (allowPrimary && primaryIdx < 0 && !state.primaryUsed) primaryIdx = 0;
  if (primaryIdx >= 0) state.primaryUsed = true;
  const ordered =
    primaryIdx > 0
      ? [actions[primaryIdx]!, ...actions.filter((_, i) => i !== primaryIdx)]
      : actions;
  const btns = ordered
    .map(
      (a, i) =>
        `<a class="btn${primaryIdx >= 0 && i === 0 ? ' primary' : ''}" href="#">${e(a.label)}</a>`,
    )
    .join('');
  return `<div class="actions">${btns}</div>`;
}

function head(s: OutlineSection, tag: 'h1' | 'h2' = 'h2'): string {
  const h = s.heading ? `<${tag}>${e(s.heading)}</${tag}>` : '';
  const ps = s.body.map((p) => `<p>${e(p)}</p>`).join('');
  return h || ps ? `<div class="head">${h}${ps}</div>` : '';
}

function renderSection(s: OutlineSection, i: number, state: RenderState, name: string): string {
  switch (s.kind) {
    case 'hero': {
      const lead = s.body.map((p) => `<p class="lead">${e(p)}</p>`).join('');
      return `<section class="hero"><div class="wrap"><div class="narrow"><h1>${e(s.heading ?? name)}</h1>${lead}${renderActions(s.actions, !state.primaryUsed, state)}</div></div></section>`;
    }
    case 'features':
    case 'pricing': {
      const cards = s.items
        .map((it) => {
          const price = s.kind === 'pricing' && it.meta ? `<p class="price">${e(it.meta)}</p>` : '';
          const body = it.body ? `<p${price ? ' class="note"' : ''}>${e(it.body)}</p>` : '';
          return `<li class="card"><h3>${e(it.title)}</h3>${price}${body}</li>`;
        })
        .join('');
      return `<section class="${s.kind}"><div class="wrap">${head(s)}<ul class="grid">${cards}</ul>${renderActions(s.actions, false, state)}</div></section>`;
    }
    case 'list': {
      const rows = s.items.map((it) => `<li>${e(it.title)}</li>`).join('');
      return `<section class="list"><div class="wrap">${head(s)}<ul class="rows">${rows}</ul>${renderActions(s.actions, false, state)}</div></section>`;
    }
    case 'quote': {
      const cite = s.items[0]?.title ? `<figcaption>${e(s.items[0].title)}</figcaption>` : '';
      const h = s.heading ? `<div class="head"><h2>${e(s.heading)}</h2></div>` : '';
      return `<section class="quote-block"><div class="wrap">${h}<figure class="quote"><blockquote><p>${e(s.body[0] ?? '')}</p></blockquote>${cite}</figure></div></section>`;
    }
    case 'cta': {
      const allow = i === state.lastCtaIndex;
      const ps = s.body.map((p) => `<p>${e(p)}</p>`).join('');
      const h = s.heading ? `<h2>${e(s.heading)}</h2>` : '';
      return `<section class="cta"><div class="wrap">${h}${ps}${renderActions(s.actions, allow, state)}</div></section>`;
    }
    case 'footer':
      return '';
    default: {
      const h = s.heading ? `<h2>${e(s.heading)}</h2>` : '';
      const ps = s.body.map((p) => `<p>${e(p)}</p>`).join('');
      const items = s.items.length
        ? `<ul class="rows">${s.items.map((it) => `<li>${e(it.title)}${it.body ? `: ${e(it.body)}` : ''}</li>`).join('')}</ul>`
        : '';
      return `<section class="content"><div class="wrap"><div class="narrow">${h}${ps ? `<div class="copy" style="margin-top:16px">${ps}</div>` : ''}</div>${items}${renderActions(s.actions, false, state)}</div></section>`;
    }
  }
}

function renderFooter(outline: PressOutline): string {
  const f = outline.sections.find((s) => s.kind === 'footer');
  const links = (f?.items ?? []).map((it) => `<li><a href="#">${e(it.title)}</a></li>`).join('');
  const small = (f?.body ?? []).map((p) => `<p>${e(p)}</p>`).join('');
  return `<footer class="foot"><div class="wrap"><span class="wordmark">${e(outline.name)}</span>${links ? `<nav aria-label="Footer"><ul>${links}</ul></nav>` : ''}${small}</div></footer>`;
}

export interface ReprintOptions {
  lang?: string;
}

/** Deterministic template reprint: a complete standalone HTML document. */
export function renderReprint(
  outline: PressOutline,
  taste: Taste,
  opts: ReprintOptions = {},
): string {
  const state: RenderState = {
    primaryUsed: false,
    lastCtaIndex: outline.sections.map((s) => s.kind).lastIndexOf('cta'),
  };
  const nav = outline.nav.length
    ? `<nav aria-label="Main"><ul>${outline.nav
        .slice(0, 6)
        .map((n) => `<li><a href="#">${e(n)}</a></li>`)
        .join('')}</ul></nav>`
    : '';
  const sections = outline.sections
    .map((s, i) => renderSection(s, i, state, outline.name))
    .join('\n');
  return `<!doctype html>
<html lang="${e(opts.lang ?? 'en')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${e(outline.name)}, reprinted in a ${e(taste.label)} taste</title>
<style>
${tasteCss(taste)}
</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap bar"><a class="wordmark" href="#">${e(outline.name)}</a>${nav}</div></header>
<main id="main">
${sections}
</main>
${renderFooter(outline)}
<p class="label">${e(reprintLabel(taste))}</p>
</body>
</html>
`;
}

/**
 * Strip anything active or external from model-written HTML: scripts, event handlers, frames,
 * media and SVG (no logos), external URLs in attributes and CSS, and @import.
 */
export function sanitizeHtml(html: string): string {
  let out = html;
  out = out.replace(/<script\b[\s\S]*?<\/script\s*>/gi, '');
  out = out.replace(/<script\b[^>]*>/gi, '');
  out = out.replace(
    /<(svg|iframe|object|video|audio|picture|canvas|noscript|template)\b[\s\S]*?<\/\1\s*>/gi,
    '',
  );
  out = out.replace(
    /<(img|iframe|object|embed|source|link|base|input type="image"|svg|video|audio|picture|track)\b[^>]*>/gi,
    '',
  );
  out = out.replace(/<meta\b[^>]*http-equiv[^>]*>/gi, '');
  out = out.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  out = out.replace(
    /\s(href|src|srcset|action|formaction|poster|background|xlink:href)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi,
    (_m, attr: string, val: string) => {
      const v = val.replace(/^["']|["']$/g, '').trim();
      if (attr.toLowerCase() === 'href' && (v.startsWith('#') || v === ''))
        return ` href="${v || '#'}"`;
      return attr.toLowerCase() === 'href' ? ' href="#"' : '';
    },
  );
  out = out.replace(/@import[^;]*;?/gi, '');
  out = out.replace(/url\(\s*(['"]?)(?!data:font)[^)]*\1\s*\)/gi, 'none');
  out = out.replace(/javascript:/gi, '');
  return out;
}

/** Ensure the inspired-by label is present in model-written HTML. */
export function ensureLabel(html: string, taste: Taste): string {
  if (html.includes(reprintLabel(taste))) return html;
  const label = `<p style="position:fixed;right:16px;bottom:16px;margin:0;padding:6px 12px;font-size:12px;border-radius:999px;background:${taste.tokens.color[taste.tokens.scheme].surface};color:${taste.tokens.color[taste.tokens.scheme].muted};border:1px solid ${taste.tokens.color[taste.tokens.scheme].line}">${e(reprintLabel(taste))}</p>`;
  return /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${label}</body>`) : html + label;
}

export interface ReprintResult {
  html: string;
  mode: 'ai' | 'template';
  costCents: number;
  error?: string;
}

const AI_SYSTEM = `You are a senior product designer who writes production HTML and CSS.
Rewrite a web page's content in a given design taste. Rules:
- Output one complete standalone HTML document and nothing else.
- Inline all CSS in one <style> tag. No JavaScript, no external fonts, stylesheets, images, icons or URLs of any kind.
- Never draw or reproduce a logo. The product name is plain text in the taste's headline font.
- Keep every heading, sentence, label and price from the outline; do not invent features or claims. You may shorten nothing and add nothing except structure.
- Use only the provided tokens for color, type, spacing, radius and shadow. Body text contrast 4.5:1 or better, 44px targets, visible focus styles, responsive down to 390px.
- One primary action per screen. Quiet, exact, generous spacing. No gradients, no emoji, no decorative effects.`;

/** Reprint HTML: Claude when live, else (or on any failure) the template. */
export async function generateReprint(
  outline: PressOutline,
  taste: Taste,
  opts: { live: boolean; refId?: string; sql?: Sql },
): Promise<ReprintResult> {
  const template = () => renderReprint(outline, taste);
  if (!opts.live) return { html: template(), mode: 'template', costCents: 0 };
  try {
    const reply = await callClaude({
      feature: 'press_reprint',
      model: MODELS.strong,
      system: AI_SYSTEM,
      effort: 'medium',
      refId: opts.refId ?? null,
      sql: opts.sql,
      content: `Taste: ${taste.label} (${taste.summary})
Tokens (scheme ${taste.tokens.scheme}): ${JSON.stringify(taste.tokens)}
Outline: ${JSON.stringify(outline)}
Add this exact line as a small fixed label at the bottom right: "${reprintLabel(taste)}"`,
    });
    const match =
      reply.text.match(/<!doctype html[\s\S]*<\/html>/i) ??
      reply.text.match(/<html[\s\S]*<\/html>/i);
    if (!match) throw new Error('no HTML document in reply');
    const html = ensureLabel(sanitizeHtml(match[0]), taste);
    return { html, mode: 'ai', costCents: reply.costCents };
  } catch (err) {
    return {
      html: template(),
      mode: 'template',
      costCents: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
