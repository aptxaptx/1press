/**
 * Flow detection (P4-04): order captured pages into flows from the links between them.
 * A flow is a path through the site's navigation graph whose page types match a template.
 */

export interface FlowPage {
  /** Normalized URL (no hash or query). */
  url: string;
  pageType: string;
  /** Normalized URLs this page links to. */
  links: string[];
}

export interface DetectedFlow {
  flowType: string;
  name: string;
  urls: string[];
  stepNotes: string[];
}

interface Template {
  flowType: string;
  name: string;
  /** Each step lists acceptable page types; the path must visit them in order. */
  steps: string[][];
  /** Used only when no earlier template produced a flow of the same type. */
  fallback?: boolean;
}

/** Ordered by preference; a page sequence is used by at most one flow. */
export const FLOW_TEMPLATES: Template[] = [
  { flowType: 'sign-up', name: 'Pricing to sign up', steps: [['home'], ['pricing'], ['sign-up']] },
  {
    flowType: 'sign-up',
    name: 'Product tour to sign up',
    steps: [['home'], ['features', 'customers'], ['sign-up']],
  },
  {
    flowType: 'subscription-upgrade',
    name: 'Plans to sales',
    steps: [['home'], ['pricing'], ['contact', 'enterprise']],
  },
  {
    flowType: 'onboarding',
    name: 'Explore to download',
    steps: [['home'], ['features', 'pricing'], ['download']],
  },
  {
    flowType: 'sign-in',
    name: 'Return and sign in',
    steps: [['home'], ['pricing', 'features', 'docs'], ['sign-in']],
  },
  {
    flowType: 'free-trial',
    name: 'Features to plans',
    steps: [['home'], ['features', 'customers', 'templates'], ['pricing']],
  },
  {
    flowType: 'product-tour',
    name: 'Product tour',
    steps: [['home'], ['features'], ['customers', 'integrations', 'templates', 'changelog']],
  },
  {
    flowType: 'subscription-upgrade',
    name: 'Enterprise review',
    steps: [['home'], ['enterprise', 'security'], ['security', 'contact', 'customers', 'pricing']],
  },
  {
    flowType: 'connect-integration',
    name: 'Browse integrations',
    steps: [['home'], ['integrations'], ['integrations', 'docs', 'sign-up', 'api-reference']],
  },
  {
    flowType: 'product-tour',
    name: 'Find the docs',
    steps: [['home'], ['docs', 'api-reference'], ['docs', 'api-reference', 'changelog']],
  },
  {
    flowType: 'contact-support',
    name: 'Get help',
    steps: [['home'], ['help-center', 'docs'], ['contact', 'help-center']],
  },
  {
    flowType: 'product-tour',
    name: 'Meet the company',
    steps: [['home'], ['about'], ['careers', 'customers', 'blog', 'contact']],
  },
  { flowType: 'sign-up', name: 'Home to sign up', steps: [['home'], ['sign-up']], fallback: true },
  { flowType: 'sign-in', name: 'Home to sign in', steps: [['home'], ['sign-in']], fallback: true },
  {
    flowType: 'onboarding',
    name: 'Home to download',
    steps: [['home'], ['download']],
    fallback: true,
  },
];

/** Locale roots like /en or /en-gb count as the home page too. */
const ROOT_PATH = /^\/?([a-z]{2}([-_][a-z]{2})?\/?)?$/i;

/** The page type a flow sees: the site root is always home, whatever the tagger called it. */
export function flowPageType(url: string, screenType: string | null | undefined): string {
  try {
    if (ROOT_PATH.test(new URL(url).pathname)) return 'home';
  } catch {
    // fall through
  }
  return screenType || 'other';
}

const NOTES: Record<string, string> = {
  home: 'The home page says what the product does and points to one primary action.',
  pricing: 'Pricing lays plans side by side so the visitor can choose without a sales call.',
  'sign-up': 'The sign-up entry asks for as little as possible to start.',
  'sign-in': 'Sign in is a short form with the account options a returning user expects.',
  features: 'A feature page shows the product doing one job, with real screens.',
  customers: 'Customer stories give proof from teams like the visitor’s.',
  contact: 'The sales page asks only what a first conversation needs.',
  enterprise: 'The enterprise page answers security and scale questions up front.',
  download: 'Download is one clear action per platform.',
  docs: 'Documentation starts from tasks, with search close at hand.',
  changelog: 'The changelog shows a steady pace of shipping.',
  integrations: 'Integrations show the product fitting into tools the visitor already uses.',
  templates: 'Templates give a working start instead of a blank page.',
  security: 'The security page answers what a reviewer needs before buying, in plain terms.',
  'help-center': 'The help center starts from common questions, with search close at hand.',
  'api-reference': 'The API reference shows each call with a working example.',
  about: 'The about page explains who builds the product and why.',
  careers: 'Careers shows the team and the open roles without filler.',
  blog: 'The blog shows what the team thinks and ships.',
};

export function stepNote(pageType: string, index: number, total: number): string {
  const base = NOTES[pageType] ?? 'This step moves the visitor one decision closer to starting.';
  return index === total - 1 && total > 2 ? `${base} It ends the flow.` : base;
}

/** All flows found in the graph, at most one per template, preferring short link chains. */
export function detectFlows(pages: FlowPage[], opts: { maxFlows?: number } = {}): DetectedFlow[] {
  const byUrl = new Map(pages.map((p) => [p.url, p]));
  const used = new Set<string>();
  const out: DetectedFlow[] = [];

  for (const t of FLOW_TEMPLATES) {
    if (t.fallback && out.some((f) => f.flowType === t.flowType)) continue;
    const path = findPath(t, pages, byUrl, used);
    if (!path) continue;
    const key = path.join(' > ');
    used.add(key);
    out.push({
      flowType: t.flowType,
      name: t.name,
      urls: path,
      stepNotes: path.map((u, i) => stepNote(byUrl.get(u)!.pageType, i, path.length)),
    });
    if (out.length >= (opts.maxFlows ?? 3)) break;
  }
  return out;
}

function findPath(
  t: Template,
  pages: FlowPage[],
  byUrl: Map<string, FlowPage>,
  used: Set<string>,
): string[] | null {
  const starts = pages.filter((p) => t.steps[0]!.includes(p.pageType));
  for (const s of starts) {
    const found = extend([s.url], 1);
    if (found) return found;
  }
  return null;

  function extend(path: string[], step: number): string[] | null {
    if (step === t.steps.length) return used.has(path.join(' > ')) ? null : path;
    const here = byUrl.get(path[path.length - 1]!)!;
    // Prefer pages linked from the current one, in link order.
    const next = here.links
      .map((l) => byUrl.get(l))
      .filter(
        (p): p is FlowPage => !!p && t.steps[step]!.includes(p.pageType) && !path.includes(p.url),
      );
    for (const n of next) {
      const r = extend([...path, n.url], step + 1);
      if (r) return r;
    }
    return null;
  }
}
