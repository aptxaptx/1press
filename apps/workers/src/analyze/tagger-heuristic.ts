/**
 * Deterministic tagger used without ANTHROPIC_API_KEY (D-08) and as the fallback when Claude
 * fails. Signals: URL path, title, headings, visible text and DOM structure (tags, roles,
 * geometry, colors). Same input, same tags.
 */
import type { PageSample, StyleSample } from '@1press/taste';
import { chroma, hue, parseColor } from '@1press/taste/color';
import type { OutlineNode, ScreenTags } from '../types';
import { extractDesignSystem, isDarkHex, normalizeFamily } from './design-system';
import { UI_ELEMENT_SLUGS, vocabName } from './vocab';

export interface TagInput {
  url: string;
  title: string;
  sample: PageSample;
  outline?: OutlineNode;
  /** Display name of the app ("Linear"); derived from the title or host when absent. */
  appName?: string;
}

/** A DOM item the detectors look at: sample elements plus outline nodes. */
interface Item {
  tag: string;
  role: string | null;
  text: string;
  box: { x: number; y: number; w: number; h: number };
  el?: StyleSample;
}

interface Ctx {
  url: URL | null;
  path: string;
  title: string;
  headings: string;
  h1: string;
  text: string;
  items: Item[];
  vw: number;
  vh: number;
}

// ---------------------------------------------------------------------------------------------
// App name

const SPLIT = /\s+[|–—·:-]\s+|\s+[|–—·]\s*/;

/** "linear.app" -> "Linear", "www.notion.so" -> "Notion", "app.mercury.com" -> "Mercury". */
export function appNameFromHost(host: string): string {
  const parts = host
    .toLowerCase()
    .replace(/^www\./, '')
    .split('.');
  const generic = new Set([
    'app',
    'www',
    'web',
    'docs',
    'my',
    'dashboard',
    'go',
    'get',
    'try',
    'blog',
    'help',
    'support',
  ]);
  const core =
    (parts.length > 2 ? parts.slice(0, -1).find((p) => !generic.has(p)) : parts[0]) ??
    parts[0] ??
    host;
  return core.charAt(0).toUpperCase() + core.slice(1);
}

export function deriveAppName(url: string, title: string): string {
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    /* not a URL */
  }
  const fromHost = host ? appNameFromHost(host) : '';
  const segs = title
    .split(SPLIT)
    .map((s) => s.trim())
    .filter(Boolean);
  const match = segs.find(
    (s) => fromHost && s.toLowerCase().replace(/[^a-z0-9]/g, '') === fromHost.toLowerCase(),
  );
  if (match) return match;
  return fromHost || (segs.length > 1 ? (segs[segs.length - 1] ?? '') : '') || 'This app';
}

// ---------------------------------------------------------------------------------------------
// Context

function flattenOutline(n: OutlineNode | undefined, out: Item[] = []): Item[] {
  if (!n) return out;
  out.push({ tag: n.tag.toLowerCase(), role: n.role, text: n.text, box: n.box });
  for (const c of n.children) flattenOutline(c, out);
  return out;
}

function buildCtx(input: TagInput): Ctx {
  let url: URL | null = null;
  try {
    url = new URL(input.url);
  } catch {
    url = null;
  }
  const s = input.sample;
  const items: Item[] = s.elements.map((e) => ({
    tag: e.tag,
    role: e.role,
    text: e.text,
    box: e.box,
    el: e,
  }));
  items.push(...flattenOutline(input.outline));
  return {
    url,
    path: (url?.pathname ?? '/').toLowerCase().replace(/\/+$/, '') || '/',
    title: (input.title || s.title || '').toLowerCase(),
    headings: s.headings
      .map((h) => h.text)
      .join(' \n ')
      .toLowerCase(),
    h1: s.headings.find((h) => h.level === 1)?.text.trim() ?? '',
    text: (s.text || '').toLowerCase(),
    items,
    vw: s.viewport.width || 1440,
    vh: s.viewport.height || 900,
  };
}

const count = (re: RegExp, s: string): number =>
  (s.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')) ?? []).length;
const has = (ctx: Ctx, pred: (i: Item) => boolean): boolean => ctx.items.some(pred);
const roleIs = (i: Item, ...roles: string[]): boolean => !!i.role && roles.includes(i.role);
const PRICE = /(?:[$€£¥]\s?\d[\d,.]*|\d[\d,.]*\s?(?:usd|eur|€))/i;
const PRICE_G = /(?:[$€£¥]\s?\d[\d,.]*|\d[\d,.]*\s?(?:usd|eur|€))/gi;
const PER_PERIOD =
  /(per (?:month|year|user|seat)|\/\s?(?:mo|month|yr|year|user|seat)\b|billed (?:monthly|annually|yearly))/i;

function priceCount(ctx: Ctx): number {
  return count(PRICE_G, ctx.text);
}

function hasPasswordField(ctx: Ctx): boolean {
  const inputs = ctx.items.filter((i) => i.tag === 'input' || roleIs(i, 'textbox'));
  return inputs.length > 0 && /\bpassword\b/.test(ctx.text);
}

function formInputs(ctx: Ctx): number {
  return ctx.items.filter(
    (i) =>
      ['input', 'textarea', 'select'].includes(i.tag) ||
      roleIs(i, 'textbox', 'combobox', 'searchbox'),
  ).length;
}

// ---------------------------------------------------------------------------------------------
// Screen type

interface Rule {
  type: string;
  /** Matches a path segment. Strong signal. */
  path?: RegExp;
  /** Matches title or headings. */
  words?: RegExp;
  /** Extra evidence from text and structure, 0..0.5. */
  extra?: (ctx: Ctx) => number;
}

const RULES: Rule[] = [
  {
    type: 'pricing',
    path: /^(pricing|plans|price|prices|upgrade)$/,
    words:
      /\b(pricing|plans? (?:and|&) pricing|choose (?:a|your) plan|simple,? transparent pricing)\b/,
    extra: (c) =>
      priceCount(c) >= 2 && PER_PERIOD.test(c.text) ? 0.4 : priceCount(c) >= 3 ? 0.2 : 0,
  },
  {
    type: 'checkout',
    path: /^(checkout|pay|payment)$/,
    words: /\b(checkout|payment details|order summary|complete (?:your )?(?:order|purchase))\b/,
    extra: (c) => (/card number|cvc|expiry|billing address/.test(c.text) ? 0.4 : 0),
  },
  {
    type: 'cart',
    path: /^(cart|basket|bag)$/,
    words: /\b(your (?:cart|bag|basket)|shopping cart)\b/,
  },
  {
    type: 'sign-up',
    path: /^(signup|sign-up|register|join|get-started|start|create-account|onboard)$/,
    words:
      /\b(sign up|create (?:an |your )?account|get started|join \w+|start (?:your )?free trial)\b/,
    extra: (c) =>
      hasPasswordField(c) && /(sign up|create account|already have an account)/.test(c.text)
        ? 0.4
        : 0,
  },
  {
    type: 'sign-in',
    path: /^(login|log-in|signin|sign-in|auth|sso|session|sessions)$/,
    words: /\b(log ?in|sign ?in|welcome back)\b/,
    extra: (c) =>
      hasPasswordField(c) &&
      /(forgot (?:your )?password|log ?in|sign ?in)/.test(c.text) &&
      formInputs(c) <= 4
        ? 0.4
        : 0,
  },
  {
    type: 'forgot-password',
    path: /^(forgot-password|reset-password|password-reset|forgot|reset)$/,
    words: /\b(forgot (?:your )?password|reset (?:your )?password)\b/,
  },
  {
    type: 'onboarding',
    path: /^(onboarding|welcome|setup)$/,
    words: /\b(let'?s get you set up|step \d+ of \d+|tell us about)\b/,
  },
  {
    type: 'waitlist',
    path: /^(waitlist|early-access)$/,
    words: /\b(join the waitlist|request (?:early )?access)\b/,
  },
  {
    type: 'dashboard',
    path: /^(dashboard|overview|home)$/,
    words: /\b(dashboard|overview)\b/,
    extra: (c) =>
      has(c, (i) => i.tag === 'canvas' || roleIs(i, 'grid')) && c.path !== '/' ? 0.2 : 0,
  },
  {
    type: 'settings',
    path: /^(settings|preferences|account|profile-settings)$/,
    words: /\b(settings|preferences)\b/,
    extra: (c) => (has(c, (i) => roleIs(i, 'switch')) ? 0.15 : 0),
  },
  {
    type: 'billing',
    path: /^(billing|subscription|invoices)$/,
    words: /\b(billing|invoices|payment method)\b/,
  },
  { type: 'profile', path: /^(profile|me|user|users|u)$/, words: /\b(profile)\b/ },
  {
    type: 'docs',
    path: /^(docs|documentation|guides?|reference|learn|manual|developers)$/,
    words: /\b(documentation|docs|guide|quickstart|getting started|introduction)\b/,
    extra: (c) => (/on this page/.test(c.text) || has(c, (i) => i.tag === 'pre') ? 0.25 : 0),
  },
  {
    type: 'api-reference',
    path: /^(api|api-reference|reference)$/,
    words: /\b(api reference|endpoints?|rest api)\b/,
  },
  {
    type: 'changelog',
    path: /^(changelog|releases|release-notes|updates|whats-new)$/,
    words: /\b(changelog|release notes|what'?s new)\b/,
  },
  {
    type: 'blog-post',
    path: /^(blog|posts?|articles?|news|journal|stories)$/,
    extra: (c) =>
      c.path.split('/').filter(Boolean).length >= 2 &&
      has(c, (i) => i.tag === 'article' || i.tag === 'time')
        ? 0.45
        : 0,
  },
  {
    type: 'blog',
    path: /^(blog|posts|articles|news|journal|stories)$/,
    words: /\b(blog|latest (?:posts|articles|news))\b/,
  },
  {
    type: 'features',
    path: /^(features|product|platform|how-it-works|tour)$/,
    words: /\b(features|everything you need)\b/,
  },
  {
    type: 'about',
    path: /^(about|about-us|company|mission|story)$/,
    words: /\b(about us|our (?:mission|story)|who we are)\b/,
  },
  {
    type: 'careers',
    path: /^(careers|jobs|join-us|work-with-us|hiring)$/,
    words: /\b(careers|open (?:roles|positions)|join (?:us|our team)|we'?re hiring)\b/,
  },
  {
    type: 'contact',
    path: /^(contact|contact-us|contact-sales|talk-to-sales|demo|book-a-demo)$/,
    words: /\b(contact (?:us|sales)|get in touch|talk to (?:sales|us)|book a demo)\b/,
  },
  {
    type: 'customers',
    path: /^(customers|case-studies|stories|showcase)$/,
    words: /\b(customers|customer stories|case studies)\b/,
  },
  {
    type: 'integrations',
    path: /^(integrations|apps|marketplace|plugins|extensions)$/,
    words: /\b(integrations|connect your tools)\b/,
  },
  {
    type: 'download',
    path: /^(download|downloads|apps|mobile)$/,
    words: /\b(download|get the app|available on)\b/,
  },
  {
    type: 'help-center',
    path: /^(help|support|help-center|faq|kb|knowledge-base)$/,
    words: /\b(help center|how can we help|support)\b/,
  },
  { type: 'search-results', path: /^(search|results)$/, words: /\b(search results|results for)\b/ },
  {
    type: 'error-404',
    path: /^(404|not-found)$/,
    words: /\b(404|page not found|not found|doesn'?t exist|could not be found)\b/,
  },
  {
    type: 'legal',
    path: /^(terms|privacy|legal|tos|cookies|dpa|privacy-policy|terms-of-service|acceptable-use)$/,
    words: /\b(terms of (?:service|use)|privacy policy|cookie policy|legal)\b/,
  },
  {
    type: 'security',
    path: /^(security|trust|compliance)$/,
    words: /\b(security|trust center|compliance)\b/,
  },
  {
    type: 'status',
    path: /^(status)$/,
    words: /\b(all systems operational|system status|uptime)\b/,
  },
  {
    type: 'enterprise',
    path: /^(enterprise|teams|business)$/,
    words: /\b(enterprise|for (?:large )?teams)\b/,
  },
  {
    type: 'comparison',
    path: /^(compare|vs|alternatives?)$/,
    words: /\b(vs\.?|versus|alternative to|compare)\b/,
  },
  { type: 'templates', path: /^(templates|gallery|examples)$/, words: /\b(templates)\b/ },
  { type: 'events', path: /^(events|webinars|conference)$/, words: /\b(events|webinars?)\b/ },
  {
    type: 'press',
    path: /^(press|newsroom|media|brand)$/,
    words: /\b(press|newsroom|press kit|brand assets)\b/,
  },
  {
    type: 'partners',
    path: /^(partners|partner|affiliates)$/,
    words: /\b(partners?|partner program)\b/,
  },
  { type: 'community', path: /^(community|forum|discord)$/, words: /\b(community|forum)\b/ },
];

interface TypePick {
  type: string;
  score: number;
}

function pickScreenType(ctx: Ctx): TypePick {
  const segs = ctx.path.split('/').filter(Boolean);
  const first = segs[0] ?? '';
  const last = segs[segs.length - 1] ?? '';
  const scores: TypePick[] = RULES.map((r, idx) => {
    let s = 0;
    if (r.path) {
      if (r.path.test(first)) s += 0.45;
      else if (segs.some((x) => r.path?.test(x))) s += 0.35;
    }
    if (r.words) {
      if (r.words.test(ctx.title)) s += 0.2;
      if (r.words.test(ctx.headings)) s += 0.2;
    }
    if (r.extra) s += r.extra(ctx);
    return { type: r.type, score: s - idx * 1e-6 };
  });
  // A blog index has the segment last; a post has more after it.
  if (segs.length >= 2 && /^(blog|posts?|articles?|news|journal)$/.test(first)) {
    const post = scores.find((x) => x.type === 'blog-post');
    if (post) post.score += 0.1;
  } else if (/^(blog|posts|articles|news|journal)$/.test(last)) {
    const post = scores.find((x) => x.type === 'blog-post');
    if (post) post.score -= 0.3;
  }
  // The site root is the home page unless something much stronger says otherwise.
  if (ctx.path === '/')
    scores.push({ type: 'home', score: 0.5 + (/\b(home|welcome)\b/.test(ctx.title) ? 0.1 : 0) });
  scores.sort((a, b) => b.score - a.score);
  const best = scores[0];
  if (best && best.score >= 0.2) return { type: best.type, score: best.score };
  return { type: 'other', score: 0 };
}

// ---------------------------------------------------------------------------------------------
// UI elements

const isSaturated = (v: string): boolean => {
  const c = parseColor(v);
  return !!c && c.a > 0.5 && chroma(c) >= 0.2;
};

type Detector = (ctx: Ctx) => boolean;

/** Detectors in salience order: the first ones found lead the alt text. */
const DETECTORS: [string, Detector][] = [
  ['pricing-table', (c) => priceCount(c) >= 2 && PER_PERIOD.test(c.text)],
  [
    'billing-toggle',
    (c) =>
      /\bmonthly\b/.test(c.text) &&
      /\b(yearly|annual(?:ly)?)\b/.test(c.text) &&
      has(
        c,
        (i) =>
          roleIs(i, 'switch', 'tab', 'radio', 'checkbox') ||
          (i.tag === 'button' && /^(monthly|yearly|annual(ly)?)\b/i.test(i.text.trim())),
      ),
  ],
  [
    'plan-card',
    (c) =>
      c.items.filter(
        (i) => i.el && i.text.length < 400 && PRICE.test(i.text) && i.el.borderRadius > 0,
      ).length >= 2,
  ],
  [
    'feature-comparison',
    (c) => priceCount(c) >= 2 && has(c, (i) => i.tag === 'table' || roleIs(i, 'table')),
  ],
  [
    'sidebar',
    (c) =>
      has(
        c,
        (i) =>
          (i.tag === 'aside' || i.tag === 'nav' || roleIs(i, 'navigation', 'complementary')) &&
          i.box.h >= c.vh * 0.6 &&
          i.box.w <= 360 &&
          i.box.w >= 120 &&
          i.box.x < 40,
      ),
  ],
  ['form', (c) => has(c, (i) => i.tag === 'form' || roleIs(i, 'form')) && formInputs(c) >= 1],
  [
    'social-login',
    (c) =>
      /(continue|sign (?:in|up)|log ?in) with (google|github|apple|microsoft|sso|saml)/.test(
        c.text,
      ),
  ],
  ['password-input', (c) => hasPasswordField(c)],
  ['email-input', (c) => formInputs(c) >= 1 && /\b(e-?mail|work email)\b/.test(c.text)],
  [
    'text-input',
    (c) => has(c, (i) => ['input', 'textarea'].includes(i.tag) || roleIs(i, 'textbox')),
  ],
  ['table', (c) => has(c, (i) => i.tag === 'table' || roleIs(i, 'table', 'grid'))],
  [
    'code-block',
    (c) => has(c, (i) => (i.tag === 'pre' || i.tag === 'code') && i.text.length >= 30),
  ],
  [
    'chart',
    (c) =>
      has(
        c,
        (i) =>
          (i.tag === 'canvas' || i.tag === 'svg') &&
          i.box.w * i.box.h >= 60000 &&
          i.box.w > i.box.h * 1.2 &&
          !roleIs(i, 'img'),
      ),
  ],
  ['modal', (c) => has(c, (i) => i.tag === 'dialog' || roleIs(i, 'dialog', 'alertdialog'))],
  ['tabs', (c) => has(c, (i) => roleIs(i, 'tablist', 'tab'))],
  ['toggle', (c) => has(c, (i) => roleIs(i, 'switch'))],
  ['accordion', (c) => has(c, (i) => i.tag === 'details' || i.tag === 'summary')],
  ['faq', (c) => /\b(faq|frequently asked questions|common questions)\b/.test(c.headings)],
  [
    'testimonial',
    (c) =>
      has(c, (i) => i.tag === 'blockquote') ||
      /\b(testimonials?|what (?:our )?(?:customers|people|users) (?:are )?say(?:ing)?|loved by)\b/.test(
        c.headings,
      ),
  ],
  [
    'logo-cloud',
    (c) =>
      /\b(trusted by|used by|loved by|powering|customers include|the world'?s best)\b/.test(
        c.text,
      ) || logoRow(c.items),
  ],
  [
    'hero',
    (c) => has(c, (i) => i.tag === 'h1' && i.box.y < c.vh * 0.7 && (i.el?.fontSize ?? 0) >= 44),
  ],
  ['card-grid', (c) => cardRow(c.items)],
  [
    'cta-banner',
    (c) =>
      has(
        c,
        (i) =>
          /^h[2-3]$/.test(i.tag) &&
          i.box.y > c.vh &&
          /\b(get started|start (?:for )?free|try \w+ (?:for )?free|ready to|sign up (?:today|now|for free))\b/i.test(
            i.text,
          ),
      ),
  ],
  [
    'search-field',
    (c) => has(c, (i) => roleIs(i, 'searchbox', 'search')) || /(⌘|ctrl\s?\+?)\s?k\b/.test(c.text),
  ],
  [
    'command-palette',
    (c) =>
      has(c, (i) => roleIs(i, 'combobox', 'listbox')) &&
      /(⌘|ctrl\s?\+?)\s?k\b/.test(c.text) &&
      has(c, (i) => roleIs(i, 'dialog')),
  ],
  ['table-of-contents', (c) => /\b(on this page|table of contents|contents)\b/.test(c.text)],
  [
    'breadcrumb',
    (c) =>
      has(
        c,
        (i) =>
          (i.tag === 'nav' || i.tag === 'ol') &&
          i.box.y < 400 &&
          i.text.length < 120 &&
          /\S\s*(\/|›|»|>)\s*\S/.test(i.text),
      ),
  ],
  [
    'pagination',
    (c) =>
      has(
        c,
        (i) =>
          (i.tag === 'nav' || roleIs(i, 'navigation')) &&
          /\b(prev(?:ious)?|next)\b/i.test(i.text) &&
          /\b\d+\b/.test(i.text),
      ),
  ],
  ['progress-bar', (c) => has(c, (i) => roleIs(i, 'progressbar') || i.tag === 'progress')],
  ['progress-steps', (c) => /\bstep \d+ of \d+\b/.test(c.text)],
  [
    'date-picker',
    (c) => has(c, (i) => roleIs(i, 'grid') && /\b(mo|tu|we|th|fr|sa|su)\b/i.test(i.text)),
  ],
  ['checkbox', (c) => has(c, (i) => roleIs(i, 'checkbox'))],
  ['radio', (c) => has(c, (i) => roleIs(i, 'radio', 'radiogroup'))],
  ['dropdown-menu', (c) => has(c, (i) => roleIs(i, 'menu', 'menubar', 'listbox'))],
  ['tooltip', (c) => has(c, (i) => roleIs(i, 'tooltip'))],
  [
    'toast',
    (c) =>
      has(
        c,
        (i) => roleIs(i, 'status', 'alert') && i.box.w > 0 && i.box.w < 520 && i.text.length > 0,
      ),
  ],
  [
    'video',
    (c) => has(c, (i) => i.tag === 'video' || (i.tag === 'iframe' && i.box.w * i.box.h > 40000)),
  ],
  [
    'carousel',
    (c) =>
      has(c, (i) => /\bslide \d+ of \d+\b/i.test(i.text)) ||
      /\b(previous|next) slide\b/.test(c.text),
  ],
  ['newsletter-signup', (c) => /\b(subscribe|newsletter)\b/.test(c.text) && formInputs(c) >= 1],
  [
    'cookie-banner',
    (c) =>
      /\bcookies?\b/.test(c.text) &&
      /\b(accept|reject|allow all|manage (?:preferences|cookies))\b/.test(c.text),
  ],
  [
    'avatar',
    (c) =>
      has(
        c,
        (i) =>
          i.tag === 'img' &&
          i.box.w > 0 &&
          i.box.w <= 64 &&
          Math.abs(i.box.w - i.box.h) <= 2 &&
          (i.el?.borderRadius ?? 0) >= i.box.w / 2 - 1,
      ),
  ],
  [
    'badge',
    (c) =>
      has(
        c,
        (i) =>
          !!i.el &&
          !i.el.interactive &&
          i.box.h > 0 &&
          i.box.h <= 28 &&
          i.text.length > 0 &&
          i.text.length <= 20 &&
          i.el.borderRadius >= 6 &&
          (parseColor(i.el.backgroundColor)?.a ?? 0) > 0.3,
      ),
  ],
  [
    'button-primary',
    (c) =>
      has(
        c,
        (i) =>
          !!i.el &&
          i.el.interactive &&
          (i.tag === 'button' || i.tag === 'a') &&
          isSaturated(i.el.backgroundColor) &&
          i.text.length > 0 &&
          i.text.length <= 40,
      ),
  ],
  [
    'announcement-bar',
    (c) =>
      has(
        c,
        (i) =>
          i.box.y < 4 &&
          i.box.h > 0 &&
          i.box.h <= 56 &&
          i.box.w >= c.vw * 0.9 &&
          i.text.length > 10 &&
          i.text.length < 140 &&
          i.tag !== 'nav' &&
          i.tag !== 'header',
      ),
  ],
  ['theme-toggle', (c) => /\b(dark mode|light mode|toggle theme|switch theme)\b/.test(c.text)],
  [
    'navbar',
    (c) =>
      has(
        c,
        (i) =>
          (i.tag === 'nav' || i.tag === 'header' || roleIs(i, 'navigation', 'banner')) &&
          i.box.y < 160 &&
          i.box.w >= c.vw * 0.5,
      ),
  ],
  ['footer', (c) => has(c, (i) => i.tag === 'footer' || roleIs(i, 'contentinfo'))],
];

function sameRow(
  items: Item[],
  minCount: number,
  pred: (i: Item) => boolean,
  sizeTol: number,
): boolean {
  const cands = items.filter(pred).sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
  for (let i = 0; i < cands.length; i++) {
    const a = cands[i];
    if (!a) continue;
    const row = cands.filter(
      (b) =>
        Math.abs(b.box.y - a.box.y) <= 12 &&
        Math.abs(b.box.h - a.box.h) <= a.box.h * sizeTol &&
        Math.abs(b.box.w - a.box.w) <= a.box.w * sizeTol,
    );
    const xs = new Set(row.map((r) => Math.round(r.box.x)));
    if (xs.size >= minCount) return true;
  }
  return false;
}

function logoRow(items: Item[]): boolean {
  return sameRow(
    items,
    4,
    (i) => (i.tag === 'img' || i.tag === 'svg') && i.box.h >= 12 && i.box.h <= 80 && i.box.w <= 240,
    0.6,
  );
}

function cardRow(items: Item[]): boolean {
  return sameRow(
    items,
    3,
    (i) =>
      !!i.el &&
      ['div', 'article', 'li', 'a', 'section'].includes(i.tag) &&
      i.el.borderRadius > 0 &&
      ((i.el.boxShadow !== '' && i.el.boxShadow !== 'none') ||
        (parseColor(i.el.backgroundColor)?.a ?? 0) > 0.5) &&
      i.box.w >= 160 &&
      i.box.h >= 100,
    0.15,
  );
}

function detectElements(ctx: Ctx): string[] {
  const found = DETECTORS.filter(([, d]) => d(ctx)).map(([slug]) => slug);
  // Form-specific inputs imply text-input; keep only the most specific.
  const set = new Set(found);
  if (set.has('password-input') || set.has('email-input')) set.delete('text-input');
  if (set.has('accordion') && set.has('faq')) set.delete('accordion');
  return found.filter((s) => set.has(s) && UI_ELEMENT_SLUGS.includes(s));
}

// ---------------------------------------------------------------------------------------------
// Styles

const SERIF =
  /(serif|georgia|times|garamond|fraunces|playfair|tiempos|lora|merriweather|caslon|baskerville|mackinac|recoleta|newsreader|source serif|ibm plex serif|libre|freight|canela|gt super|domaine)/i;

export function detectStyles(sample: PageSample): string[] {
  const ds = extractDesignSystem([sample]);
  const styles = new Set<string>();
  const bg = ds.palette.find((p) => p.role === 'background')?.hex ?? null;
  if (isDarkHex(bg)) styles.add('dark');
  const saturated = ds.palette.filter((p) => {
    const c = parseColor(p.hex);
    return !!c && chroma(c) >= 0.2 && (p.share >= 0.005 || p.role === 'accent');
  });
  const hues = new Set(
    saturated.map((p) => Math.round(hue(parseColor(p.hex) ?? { r: 0, g: 0, b: 0, a: 1 }) / 40) % 9),
  );
  if (saturated.length === 0) styles.add('monochrome');
  else if (hues.size >= 3) styles.add('colorful');
  if (
    saturated.length <= 1 &&
    ds.fonts.filter((f) => f.role !== 'mono').length <= 2 &&
    ds.shadows.length <= 2
  )
    styles.add('minimal');
  const heading = ds.fonts.find((f) => f.role === 'heading')?.family ?? '';
  const body = ds.fonts.find((f) => f.role === 'body')?.family ?? '';
  if (SERIF.test(heading) && !/sans/i.test(heading)) {
    styles.add('serif');
    if (SERIF.test(body) && !/sans/i.test(body)) styles.add('editorial');
  }
  const big = (e: StyleSample): boolean => e.box.w * e.box.h >= sample.viewport.width * 200;
  if (sample.elements.some((e) => big(e) && /gradient\(/.test(e.backgroundImage)))
    styles.add('gradient');
  if (sample.elements.some((e) => /backdrop-filter[^;]*blur|blur\(/.test(e.effects) && big(e)))
    styles.add('glassy');
  const radii = sample.elements
    .filter(
      (e) => (e.interactive && (parseColor(e.backgroundColor)?.a ?? 0) > 0.5) || e.tag === 'img',
    )
    .map((e) => e.borderRadius);
  if (radii.length >= 4) {
    const sorted = [...radii].sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)] ?? 0;
    if (med >= 12) styles.add('rounded');
    else if (med === 0) styles.add('sharp');
  }
  const mono = ds.fonts.filter((f) => f.role === 'mono').reduce((a, f) => a + f.share, 0);
  if (mono >= 0.15 || /mono/i.test(normalizeFamily(body))) styles.add('technical');
  if (
    sample.elements.some(
      (e) =>
        e.tag === 'img' &&
        e.box.w * e.box.h >= sample.viewport.width * sample.viewport.height * 0.25,
    )
  )
    styles.add('photographic');
  const order = [
    'dark',
    'minimal',
    'editorial',
    'serif',
    'technical',
    'colorful',
    'monochrome',
    'gradient',
    'glassy',
    'photographic',
    'rounded',
    'sharp',
  ];
  return order.filter((s) => styles.has(s)).slice(0, 4);
}

// ---------------------------------------------------------------------------------------------
// Copy

/** "sign-in" -> "sign in", "error-404" -> "404 error", "home" -> "home". */
export function screenTypeLabel(type: string): string {
  if (type === 'other') return '';
  if (type === 'docs') return 'docs';
  if (type === 'faq') return 'FAQ';
  return vocabName('screen_type', type)
    .toLowerCase()
    .replace(/ page$/, '');
}

export function elementPhrase(slug: string): string {
  const name = vocabName('ui_element', slug);
  return name === 'FAQ' ? 'FAQ' : name.toLowerCase();
}

export function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** Elements worth naming in alt text: structural chrome (navbar, footer) only when nothing else. */
function altElements(elements: string[]): string[] {
  const chrome = new Set(['navbar', 'footer', 'button-primary', 'text-input', 'badge', 'avatar']);
  const main = elements.filter((e) => !chrome.has(e));
  return (main.length ? main : elements).slice(0, 3);
}

/** "a pricing table", "an FAQ"; plurals ("social login buttons") take no article. */
function withArticle(phrase: string): string {
  const first = phrase.split(/[ ,]/)[0] ?? '';
  if (/s$/.test(first) || /buttons\b/.test(phrase.split(',')[0] ?? '')) return phrase;
  return `${/^[aeiou]|^FAQ/i.test(phrase) ? 'an' : 'a'} ${phrase}`;
}

export function composeCopy(
  app: string,
  type: string,
  elements: string[],
  h1: string,
): Pick<ScreenTags, 'title' | 'altText' | 'summary'> {
  const label = screenTypeLabel(type);
  const title = label ? `${app} ${label} page` : `${app} page`;
  const named = altElements(elements).map(elementPhrase);
  const altText = named.length ? `${title} with ${joinList(named)}` : title;
  const head = h1.replace(/\s+/g, ' ').trim().slice(0, 90);
  const lead = label ? `The ${app} ${label} page` : `This ${app} page`;
  let summary = head ? `${lead} leads with "${head}"` : lead;
  summary += named.length ? `${head ? ' and' : ''} includes ${withArticle(joinList(named))}.` : '.';
  return { title, altText, summary };
}

// ---------------------------------------------------------------------------------------------

/** Tag a screen from DOM signals only. Deterministic. */
export function heuristicTags(input: TagInput): ScreenTags {
  const ctx = buildCtx(input);
  const pick = pickScreenType(ctx);
  const uiElements = detectElements(ctx);
  const styles = detectStyles(input.sample);
  const app = input.appName?.trim() || deriveAppName(input.url, input.title || input.sample.title);
  const copy = composeCopy(app, pick.type, uiElements, ctx.h1);
  // Confidence: screen-type evidence dominates; a page with almost no DOM is never confident.
  let confidence = Math.min(0.9, 0.3 + pick.score * 0.75);
  if (pick.type === 'other') confidence = 0.3;
  if (input.sample.elements.length < 10) confidence = Math.min(confidence, 0.4);
  return {
    screenType: pick.type,
    uiElements,
    styles,
    ...copy,
    confidence: Math.round(confidence * 100) / 100,
    tagger: 'heuristic',
  };
}
