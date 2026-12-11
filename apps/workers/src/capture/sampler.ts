/**
 * In-page sampler. `samplePage` runs inside the browser via page.evaluate and must stay
 * self-contained: no imports, no closures over module scope. It is sent as source text with a
 * `__name` shim, because tsx/esbuild may wrap named inner functions in `__name(...)` calls.
 */
import type { Page } from 'playwright';
import type { PageSample, StyleSample } from '@1press/taste';
import type { OutlineNode, Theme } from '../types';

export interface SamplerOptions {
  theme: Theme;
  maxElements: number;
  maxOutlineNodes: number;
  maxOutlineDepth: number;
  maxLinks: number;
}

export interface SamplerOutput {
  sample: PageSample;
  outline: OutlineNode;
  links: { href: string; text: string; inNav: boolean }[];
}

export const DEFAULT_SAMPLER_OPTIONS: Omit<SamplerOptions, 'theme'> = {
  maxElements: 1500,
  maxOutlineNodes: 400,
  maxOutlineDepth: 12,
  maxLinks: 300,
};

/** Runs in the page. Keep every helper inside. */
export function samplePage(opts: SamplerOptions): SamplerOutput {
  const SKIP = new Set([
    'script',
    'style',
    'noscript',
    'template',
    'head',
    'meta',
    'link',
    'title',
    'br',
    'wbr',
  ]);
  const INTERACTIVE_TAGS = new Set([
    'a',
    'button',
    'input',
    'select',
    'textarea',
    'summary',
    'option',
  ]);
  const INTERACTIVE_ROLES = new Set([
    'button',
    'link',
    'checkbox',
    'radio',
    'switch',
    'tab',
    'menuitem',
    'menuitemcheckbox',
    'menuitemradio',
    'option',
    'textbox',
    'combobox',
    'searchbox',
    'slider',
    'spinbutton',
    'treeitem',
  ]);
  const IMPLICIT_ROLES: Record<string, string> = {
    nav: 'navigation',
    header: 'banner',
    footer: 'contentinfo',
    main: 'main',
    aside: 'complementary',
    form: 'form',
    a: 'link',
    button: 'button',
    img: 'img',
    input: 'textbox',
    select: 'combobox',
    textarea: 'textbox',
    ul: 'list',
    ol: 'list',
    li: 'listitem',
    table: 'table',
    dialog: 'dialog',
    h1: 'heading',
    h2: 'heading',
    h3: 'heading',
    h4: 'heading',
    h5: 'heading',
    h6: 'heading',
    section: 'region',
    article: 'article',
  };
  const sx = window.scrollX;
  const sy = window.scrollY;
  const px = (v: string): number => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  };
  const pxOrNull = (v: string): number | null => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : null;
  };
  const collapse = (s: string): string => s.replace(/\s+/g, ' ').trim();
  const alphaOf = (c: string): number => {
    const s = c.trim().toLowerCase();
    if (!s || s === 'transparent') return 0;
    const slash = s.match(/\/\s*([\d.]+)(%?)\s*\)$/);
    if (slash && slash[1]) return slash[2] ? parseFloat(slash[1]) / 100 : parseFloat(slash[1]);
    const rgba = s.match(/^rgba\(([^)]+)\)$/);
    if (rgba && rgba[1]) {
      const parts = rgba[1].split(',');
      if (parts.length === 4 && parts[3] !== undefined) return parseFloat(parts[3]);
    }
    return 1;
  };
  const styleCache = new Map<Element, CSSStyleDeclaration>();
  const cs = (el: Element): CSSStyleDeclaration => {
    let s = styleCache.get(el);
    if (!s) {
      s = getComputedStyle(el);
      styleCache.set(el, s);
    }
    return s;
  };
  const rootScheme = getComputedStyle(document.documentElement).colorScheme || '';
  const canvas =
    opts.theme === 'dark' && rootScheme.includes('dark') ? 'rgb(18, 18, 18)' : 'rgb(255, 255, 255)';
  const bgCache = new Map<Element, string>();
  const effectiveBg = (el: Element | null): string => {
    if (!el) return canvas;
    const hit = bgCache.get(el);
    if (hit) return hit;
    const bg = cs(el).backgroundColor;
    const out = alphaOf(bg) >= 1 ? bg : effectiveBg(el.parentElement);
    bgCache.set(el, out);
    return out;
  };
  const isVisible = (el: Element, s: CSSStyleDeclaration, r: DOMRect): boolean =>
    s.display !== 'none' &&
    s.visibility !== 'hidden' &&
    s.visibility !== 'collapse' &&
    parseFloat(s.opacity) > 0 &&
    r.width > 0 &&
    r.height > 0;
  const ownText = (el: Element): string => {
    let t = '';
    for (const n of Array.from(el.childNodes))
      if (n.nodeType === Node.TEXT_NODE) t += n.textContent ?? '';
    if (!t.trim()) {
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)
        t = el.value || el.placeholder || '';
      else if (el instanceof HTMLImageElement) t = el.alt || '';
      else if (el.tagName.toLowerCase() === 'button' || el.getAttribute('role') === 'button')
        t = el.getAttribute('aria-label') ?? '';
    }
    return collapse(t).slice(0, 200);
  };
  const roleOf = (el: Element): string | null =>
    el.getAttribute('role') || IMPLICIT_ROLES[el.tagName.toLowerCase()] || null;
  const isInteractive = (el: Element): boolean => {
    const tag = el.tagName.toLowerCase();
    if (INTERACTIVE_TAGS.has(tag)) return tag !== 'a' || el.hasAttribute('href');
    const role = el.getAttribute('role');
    if (role && INTERACTIVE_ROLES.has(role)) return true;
    const ti = el.getAttribute('tabindex');
    if (ti !== null && Number(ti) >= 0) return true;
    return (el as HTMLElement).isContentEditable === true;
  };
  const effectsOf = (s: CSSStyleDeclaration): string => {
    const parts: string[] = [];
    if (s.filter && s.filter !== 'none') parts.push(`filter:${s.filter}`);
    const bf = s.getPropertyValue('backdrop-filter');
    if (bf && bf !== 'none') parts.push(`backdrop-filter:${bf}`);
    if (s.textShadow && s.textShadow !== 'none') parts.push(`text-shadow:${s.textShadow}`);
    if (s.mixBlendMode && s.mixBlendMode !== 'normal')
      parts.push(`mix-blend-mode:${s.mixBlendMode}`);
    return parts.join(';');
  };

  // Elements in document order.
  const elements: StyleSample[] = [];
  const headings: { level: number; text: string }[] = [];
  const visit = (el: Element): void => {
    if (elements.length >= opts.maxElements) return;
    const tag = el.tagName.toLowerCase();
    if (SKIP.has(tag)) return;
    const s = cs(el);
    if (s.display === 'none') return;
    const r = el.getBoundingClientRect();
    const visible = isVisible(el, s, r);
    if (visible) {
      const sample: StyleSample = {
        tag,
        text: ownText(el),
        box: {
          x: Math.round(r.left + sx),
          y: Math.round(r.top + sy),
          w: Math.round(r.width),
          h: Math.round(r.height),
        },
        fontFamily: s.fontFamily,
        fontSize: px(s.fontSize),
        fontWeight: parseInt(s.fontWeight, 10) || 400,
        lineHeight: s.lineHeight === 'normal' ? null : pxOrNull(s.lineHeight),
        letterSpacing: s.letterSpacing === 'normal' ? null : pxOrNull(s.letterSpacing),
        textTransform: s.textTransform,
        color: s.color,
        backgroundColor: s.backgroundColor,
        effectiveBackground: effectiveBg(el),
        backgroundImage: s.backgroundImage,
        borderRadius: px(s.borderTopLeftRadius),
        boxShadow: s.boxShadow,
        margin: [px(s.marginTop), px(s.marginRight), px(s.marginBottom), px(s.marginLeft)],
        padding: [px(s.paddingTop), px(s.paddingRight), px(s.paddingBottom), px(s.paddingLeft)],
        gap: s.rowGap === 'normal' || s.rowGap === '' ? null : pxOrNull(s.rowGap),
        interactive: isInteractive(el),
        role: roleOf(el),
        effects: effectsOf(s),
      };
      elements.push(sample);
      const hm = tag.match(/^h([1-6])$/);
      const ariaLevel =
        el.getAttribute('role') === 'heading' ? Number(el.getAttribute('aria-level') ?? 2) : 0;
      const level = hm && hm[1] ? Number(hm[1]) : ariaLevel;
      if (level) {
        const text = collapse((el as HTMLElement).innerText ?? el.textContent ?? '').slice(0, 200);
        if (text) headings.push({ level, text });
      }
    }
    if (tag === 'svg') return;
    for (const child of Array.from(el.children)) visit(child);
  };
  if (document.body) visit(document.body);

  // Root custom properties.
  const rootVars: Record<string, string> = {};
  const rootStyle = getComputedStyle(document.documentElement);
  for (let i = 0; i < rootStyle.length && Object.keys(rootVars).length < 300; i++) {
    const name = rootStyle.item(i);
    if (name.startsWith('--')) rootVars[name] = rootStyle.getPropertyValue(name).trim();
  }
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules)) {
      if (
        !(rule instanceof CSSStyleRule) ||
        !/(^|,)\s*(:root|html)\s*(,|$)/.test(rule.selectorText)
      )
        continue;
      for (let i = 0; i < rule.style.length && Object.keys(rootVars).length < 300; i++) {
        const name = rule.style.item(i);
        if (name.startsWith('--') && !(name in rootVars)) {
          rootVars[name] =
            rootStyle.getPropertyValue(name).trim() || rule.style.getPropertyValue(name).trim();
        }
      }
    }
  }

  // Outline: visible elements, single-child wrappers collapsed, depth and count limited.
  let budget = opts.maxOutlineNodes;
  const outlineOf = (el: Element, depth: number): OutlineNode | null => {
    if (budget <= 0) return null;
    const tag = el.tagName.toLowerCase();
    if (SKIP.has(tag)) return null;
    const s = cs(el);
    const r = el.getBoundingClientRect();
    if (!isVisible(el, s, r)) return null;
    let kids = Array.from(el.children);
    // Collapse plain wrappers with one element child and no own text.
    let node: Element = el;
    while (
      kids.length === 1 &&
      !ownText(node) &&
      !roleOf(node) &&
      ['div', 'span'].includes(node.tagName.toLowerCase())
    ) {
      const only = kids[0];
      if (!only) break;
      node = only;
      kids = Array.from(node.children);
    }
    const nr = node.getBoundingClientRect();
    budget--;
    const out: OutlineNode = {
      tag: node.tagName.toLowerCase(),
      role: roleOf(node),
      text: ownText(node).slice(0, 80),
      box: {
        x: Math.round(nr.left + sx),
        y: Math.round(nr.top + sy),
        w: Math.round(nr.width),
        h: Math.round(nr.height),
      },
      children: [],
    };
    if (depth < opts.maxOutlineDepth && out.tag !== 'svg') {
      for (const k of kids) {
        const c = outlineOf(k, depth + 1);
        if (c) out.children.push(c);
        if (budget <= 0) break;
      }
    }
    return out;
  };
  const outline: OutlineNode = (document.body && outlineOf(document.body, 0)) || {
    tag: 'body',
    role: null,
    text: '',
    box: { x: 0, y: 0, w: 0, h: 0 },
    children: [],
  };

  // Links, same-site first.
  const seen = new Set<string>();
  const host = location.hostname.replace(/^www\./, '');
  const links: { href: string; text: string; inNav: boolean }[] = [];
  for (const a of Array.from(document.querySelectorAll('a[href]'))) {
    // SVG <a> elements expose href as an SVGAnimatedString, so resolve the attribute instead.
    let abs = '';
    try {
      abs = new URL(a.getAttribute('href') ?? '', document.baseURI).href;
    } catch {
      continue;
    }
    const href = abs.split('#')[0] ?? '';
    if (!/^https?:/i.test(href) || seen.has(href)) continue;
    seen.add(href);
    links.push({
      href,
      text: collapse((a as HTMLElement).innerText || a.getAttribute('aria-label') || '').slice(
        0,
        120,
      ),
      inNav: !!a.closest('nav, header, [role="navigation"], [role="banner"]'),
    });
  }
  const sameSite = (h: string): boolean => {
    try {
      const lh = new URL(h).hostname.replace(/^www\./, '');
      return lh === host || lh.endsWith('.' + host);
    } catch {
      return false;
    }
  };
  links.sort((a, b) => Number(sameSite(b.href)) - Number(sameSite(a.href)));

  const sample: PageSample = {
    url: location.href,
    title: document.title,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    theme: opts.theme,
    elements,
    headings,
    text: collapse(document.body?.innerText ?? '').slice(0, 50_000),
    focusVisible: null,
    rootVars,
  };
  return { sample, outline, links: links.slice(0, opts.maxLinks) };
}

/** Shim for esbuild's keepNames helper, installed before any evaluated source. */
export const NAME_SHIM =
  'var __name = globalThis.__name || function (f) { return f; }; globalThis.__name = __name;';

/** Runs the sampler in the page and probes focus visibility. */
export async function runSampler(
  page: Page,
  theme: Theme,
  overrides: Partial<SamplerOptions> = {},
): Promise<SamplerOutput> {
  const opts: SamplerOptions = { ...DEFAULT_SAMPLER_OPTIONS, ...overrides, theme };
  const src = `(() => { ${NAME_SHIM} return (${samplePage.toString()})(${JSON.stringify(opts)}); })()`;
  const out = (await page.evaluate(src)) as SamplerOutput;
  out.sample.focusVisible = await probeFocusVisible(page);
  return out;
}

/** Runs in the page: compares the focused element's outline/box-shadow with its blurred state. */
export function focusDelta(): { interactive: boolean; changed: boolean } | null {
  const el = document.activeElement as HTMLElement | null;
  if (!el || el === document.body || el === document.documentElement) return null;
  const tag = el.tagName.toLowerCase();
  const interactive =
    ['a', 'button', 'input', 'select', 'textarea', 'summary'].includes(tag) ||
    el.tabIndex >= 0 ||
    el.getAttribute('role') !== null;
  const pick = (s: CSSStyleDeclaration) =>
    [
      s.outlineStyle,
      s.outlineWidth,
      s.outlineColor,
      s.boxShadow,
      s.borderColor,
      s.backgroundColor,
      s.textDecorationLine,
    ].join('|');
  const focused = getComputedStyle(el);
  const visibleOutline = focused.outlineStyle !== 'none' && parseFloat(focused.outlineWidth) > 0;
  const a = pick(focused);
  el.blur();
  const b = pick(getComputedStyle(el));
  el.focus({ preventScroll: true });
  return { interactive, changed: visibleOutline || a !== b };
}

/**
 * Tabs up to 4 times. True as soon as a focused interactive element looks different from its
 * unfocused state; false if interactive elements were reached and none changed; null if the
 * probe could not reach any element.
 */
export async function probeFocusVisible(page: Page, tabs = 4): Promise<boolean | null> {
  const src = `(() => { ${NAME_SHIM} return (${focusDelta.toString()})(); })()`;
  let sawInteractive = false;
  try {
    for (let i = 0; i < tabs; i++) {
      await page.keyboard.press('Tab');
      const d = (await page.evaluate(src)) as ReturnType<typeof focusDelta>;
      if (!d || !d.interactive) continue;
      sawInteractive = true;
      if (d.changed) return true;
    }
    return sawInteractive ? false : null;
  } catch {
    return null;
  } finally {
    await page
      .evaluate(
        'document.activeElement && document.activeElement.blur && document.activeElement.blur()',
      )
      .catch(() => {});
  }
}
