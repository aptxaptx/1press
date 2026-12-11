/**
 * Controlled vocabulary for the taggers (CLAUDE.md section 10: 60+ screen types, 100+ UI
 * elements, styles, categories). This file is the single source the workers use; main lane
 * seeds the canonical taxonomy table from it. Slugs are lowercase kebab-case.
 */

export interface VocabTerm {
  slug: string;
  name: string;
}

const t = (slug: string, name: string): VocabTerm => ({ slug, name });

export const SCREEN_TYPES: readonly VocabTerm[] = [
  t('home', 'Home'),
  t('landing', 'Landing page'),
  t('pricing', 'Pricing'),
  t('checkout', 'Checkout'),
  t('cart', 'Cart'),
  t('payment', 'Payment'),
  t('order-confirmation', 'Order confirmation'),
  t('sign-in', 'Sign in'),
  t('sign-up', 'Sign up'),
  t('forgot-password', 'Forgot password'),
  t('verification', 'Verification'),
  t('onboarding', 'Onboarding'),
  t('welcome', 'Welcome'),
  t('paywall', 'Paywall'),
  t('dashboard', 'Dashboard'),
  t('analytics', 'Analytics'),
  t('settings', 'Settings'),
  t('account', 'Account'),
  t('billing', 'Billing'),
  t('profile', 'Profile'),
  t('team', 'Team'),
  t('notifications', 'Notifications'),
  t('inbox', 'Inbox'),
  t('chat', 'Chat'),
  t('feed', 'Feed'),
  t('detail', 'Detail'),
  t('list', 'List'),
  t('calendar', 'Calendar'),
  t('editor', 'Editor'),
  t('file-browser', 'File browser'),
  t('map', 'Map'),
  t('docs', 'Documentation'),
  t('api-reference', 'API reference'),
  t('changelog', 'Changelog'),
  t('blog', 'Blog'),
  t('blog-post', 'Blog post'),
  t('features', 'Features'),
  t('product', 'Product'),
  t('product-detail', 'Product detail'),
  t('catalog', 'Catalog'),
  t('about', 'About'),
  t('careers', 'Careers'),
  t('job-detail', 'Job detail'),
  t('contact', 'Contact'),
  t('customers', 'Customers'),
  t('case-study', 'Case study'),
  t('integrations', 'Integrations'),
  t('marketplace', 'Marketplace'),
  t('templates', 'Templates'),
  t('download', 'Download'),
  t('help-center', 'Help center'),
  t('faq', 'FAQ'),
  t('community', 'Community'),
  t('events', 'Events'),
  t('search-results', 'Search results'),
  t('empty-state', 'Empty state'),
  t('error-404', '404 error'),
  t('error', 'Error'),
  t('legal', 'Legal'),
  t('security', 'Security'),
  t('status', 'Status'),
  t('enterprise', 'Enterprise'),
  t('comparison', 'Comparison'),
  t('press', 'Press'),
  t('partners', 'Partners'),
  t('waitlist', 'Waitlist'),
  t('other', 'Other'),
];

export const UI_ELEMENTS: readonly VocabTerm[] = [
  t('navbar', 'Navigation bar'),
  t('sidebar', 'Sidebar navigation'),
  t('footer', 'Footer'),
  t('hero', 'Hero'),
  t('pricing-table', 'Pricing table'),
  t('plan-card', 'Plan card'),
  t('billing-toggle', 'Billing toggle'),
  t('feature-comparison', 'Feature comparison table'),
  t('faq', 'FAQ'),
  t('testimonial', 'Testimonial'),
  t('logo-cloud', 'Logo cloud'),
  t('cta-banner', 'Call to action banner'),
  t('announcement-bar', 'Announcement bar'),
  t('tabs', 'Tabs'),
  t('segmented-control', 'Segmented control'),
  t('accordion', 'Accordion'),
  t('modal', 'Modal'),
  t('drawer', 'Drawer'),
  t('popover', 'Popover'),
  t('tooltip', 'Tooltip'),
  t('dropdown-menu', 'Dropdown menu'),
  t('context-menu', 'Context menu'),
  t('command-palette', 'Command palette'),
  t('toast', 'Toast'),
  t('alert', 'Alert'),
  t('banner', 'Banner'),
  t('table', 'Table'),
  t('data-grid', 'Data grid'),
  t('list', 'List'),
  t('form', 'Form'),
  t('text-input', 'Text input'),
  t('password-input', 'Password input'),
  t('email-input', 'Email input'),
  t('textarea', 'Text area'),
  t('select', 'Select'),
  t('checkbox', 'Checkbox'),
  t('radio', 'Radio buttons'),
  t('toggle', 'Toggle'),
  t('slider', 'Slider'),
  t('stepper', 'Stepper'),
  t('date-picker', 'Date picker'),
  t('time-picker', 'Time picker'),
  t('color-picker', 'Color picker'),
  t('file-upload', 'File upload'),
  t('search-field', 'Search field'),
  t('filter-bar', 'Filter bar'),
  t('sort-control', 'Sort control'),
  t('button-primary', 'Primary button'),
  t('button-secondary', 'Secondary button'),
  t('icon-button', 'Icon button'),
  t('link', 'Link'),
  t('social-login', 'Social login buttons'),
  t('breadcrumb', 'Breadcrumb'),
  t('pagination', 'Pagination'),
  t('progress-bar', 'Progress bar'),
  t('progress-steps', 'Progress steps'),
  t('spinner', 'Spinner'),
  t('skeleton', 'Skeleton loader'),
  t('avatar', 'Avatar'),
  t('avatar-group', 'Avatar group'),
  t('badge', 'Badge'),
  t('tag', 'Tag'),
  t('chip', 'Chip'),
  t('card', 'Card'),
  t('card-grid', 'Card grid'),
  t('bento-grid', 'Bento grid'),
  t('stat-card', 'Stat card'),
  t('chart', 'Chart'),
  t('sparkline', 'Sparkline'),
  t('kanban', 'Kanban board'),
  t('timeline', 'Timeline'),
  t('calendar', 'Calendar'),
  t('code-block', 'Code block'),
  t('code-tabs', 'Code tabs'),
  t('video', 'Video'),
  t('image', 'Image'),
  t('illustration', 'Illustration'),
  t('product-screenshot', 'Product screenshot'),
  t('carousel', 'Carousel'),
  t('gallery', 'Gallery'),
  t('map', 'Map'),
  t('rating', 'Rating'),
  t('review', 'Review'),
  t('quote', 'Quote'),
  t('newsletter-signup', 'Newsletter signup'),
  t('cookie-banner', 'Cookie banner'),
  t('empty-state', 'Empty state'),
  t('onboarding-checklist', 'Onboarding checklist'),
  t('chat-bubble', 'Chat bubble'),
  t('chat-input', 'Chat input'),
  t('notification-list', 'Notification list'),
  t('comment-thread', 'Comment thread'),
  t('rich-text-editor', 'Rich text editor'),
  t('toolbar', 'Toolbar'),
  t('tab-bar', 'Tab bar'),
  t('bottom-sheet', 'Bottom sheet'),
  t('floating-action-button', 'Floating action button'),
  t('divider', 'Divider'),
  t('keyboard-shortcut', 'Keyboard shortcut hint'),
  t('status-indicator', 'Status indicator'),
  t('team-grid', 'Team grid'),
  t('job-list', 'Job list'),
  t('changelog-entry', 'Changelog entry'),
  t('article', 'Article'),
  t('table-of-contents', 'Table of contents'),
  t('mega-menu', 'Mega menu'),
  t('language-switcher', 'Language switcher'),
  t('theme-toggle', 'Theme toggle'),
];

export const STYLES: readonly VocabTerm[] = [
  t('minimal', 'Minimal'),
  t('dark', 'Dark'),
  t('light', 'Light'),
  t('editorial', 'Editorial'),
  t('playful', 'Playful'),
  t('brutalist', 'Brutalist'),
  t('glassy', 'Glassy'),
  t('corporate', 'Corporate'),
  t('illustrated', 'Illustrated'),
  t('photographic', 'Photographic'),
  t('monochrome', 'Monochrome'),
  t('colorful', 'Colorful'),
  t('gradient', 'Gradient'),
  t('dense', 'Dense'),
  t('airy', 'Airy'),
  t('rounded', 'Rounded'),
  t('sharp', 'Sharp'),
  t('serif', 'Serif type'),
  t('technical', 'Technical'),
  t('retro', 'Retro'),
  t('3d', '3D'),
  t('skeuomorphic', 'Skeuomorphic'),
];

export const CATEGORIES: readonly VocabTerm[] = [
  t('fintech', 'Fintech'),
  t('dev-tools', 'Developer tools'),
  t('productivity', 'Productivity'),
  t('ai', 'AI'),
  t('design', 'Design'),
  t('social', 'Social'),
  t('commerce', 'Commerce'),
  t('travel', 'Travel'),
  t('health', 'Health and fitness'),
  t('education', 'Education'),
  t('media', 'Media and entertainment'),
  t('crypto', 'Crypto'),
  t('communication', 'Communication'),
  t('analytics', 'Analytics'),
  t('security', 'Security'),
  t('infrastructure', 'Infrastructure'),
  t('marketing', 'Marketing'),
  t('sales', 'Sales and CRM'),
  t('hr', 'HR and recruiting'),
  t('food', 'Food and delivery'),
  t('transport', 'Transport'),
  t('real-estate', 'Real estate'),
  t('music', 'Music'),
  t('news', 'News'),
  t('gaming', 'Gaming'),
  t('government', 'Government'),
  t('nonprofit', 'Nonprofit'),
  t('other', 'Other'),
];

export type VocabKind = 'screen_type' | 'ui_element' | 'style' | 'category';

export const VOCAB: Record<VocabKind, readonly VocabTerm[]> = {
  screen_type: SCREEN_TYPES,
  ui_element: UI_ELEMENTS,
  style: STYLES,
  category: CATEGORIES,
};

const slugSets: Record<VocabKind, Set<string>> = {
  screen_type: new Set(SCREEN_TYPES.map((x) => x.slug)),
  ui_element: new Set(UI_ELEMENTS.map((x) => x.slug)),
  style: new Set(STYLES.map((x) => x.slug)),
  category: new Set(CATEGORIES.map((x) => x.slug)),
};

export const SCREEN_TYPE_SLUGS: readonly string[] = SCREEN_TYPES.map((x) => x.slug);
export const UI_ELEMENT_SLUGS: readonly string[] = UI_ELEMENTS.map((x) => x.slug);
export const STYLE_SLUGS: readonly string[] = STYLES.map((x) => x.slug);
export const CATEGORY_SLUGS: readonly string[] = CATEGORIES.map((x) => x.slug);

export const isScreenType = (s: string): boolean => slugSets.screen_type.has(s);
export const isUiElement = (s: string): boolean => slugSets.ui_element.has(s);
export const isStyle = (s: string): boolean => slugSets.style.has(s);
export const isCategory = (s: string): boolean => slugSets.category.has(s);
export const isVocab = (kind: VocabKind, s: string): boolean => slugSets[kind].has(s);

/** Display name for a slug, or the slug itself when unknown. */
export function vocabName(kind: VocabKind, slug: string): string {
  return VOCAB[kind].find((x) => x.slug === slug)?.name ?? slug;
}

/** Lowercase kebab-case: "Sign In" -> "sign-in", "pricing_table" -> "pricing-table". */
export function toSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[_\s/]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Common synonyms the model or people use for vocabulary slugs. */
const SYNONYMS: Record<VocabKind, Record<string, string>> = {
  screen_type: {
    login: 'sign-in',
    signin: 'sign-in',
    'log-in': 'sign-in',
    register: 'sign-up',
    signup: 'sign-up',
    registration: 'sign-up',
    homepage: 'home',
    'home-page': 'home',
    'landing-page': 'landing',
    plans: 'pricing',
    'pricing-page': 'pricing',
    documentation: 'docs',
    'not-found': 'error-404',
    '404': 'error-404',
    'release-notes': 'changelog',
    article: 'blog-post',
    preferences: 'settings',
    'search-result': 'search-results',
    search: 'search-results',
    terms: 'legal',
    privacy: 'legal',
    jobs: 'careers',
    help: 'help-center',
    support: 'help-center',
  },
  ui_element: {
    nav: 'navbar',
    navigation: 'navbar',
    header: 'navbar',
    'top-nav': 'navbar',
    'side-nav': 'sidebar',
    'sidebar-navigation': 'sidebar',
    dialog: 'modal',
    switch: 'toggle',
    snackbar: 'toast',
    input: 'text-input',
    'search-bar': 'search-field',
    search: 'search-field',
    button: 'button-primary',
    'primary-button': 'button-primary',
    cta: 'button-primary',
    'secondary-button': 'button-secondary',
    'pricing-card': 'plan-card',
    'price-toggle': 'billing-toggle',
    logos: 'logo-cloud',
    'customer-logos': 'logo-cloud',
    testimonials: 'testimonial',
    'code-snippet': 'code-block',
    code: 'code-block',
    dropdown: 'dropdown-menu',
    menu: 'dropdown-menu',
    grid: 'card-grid',
    cards: 'card-grid',
    graph: 'chart',
    steps: 'progress-steps',
    datepicker: 'date-picker',
    'cookie-consent': 'cookie-banner',
    'oauth-buttons': 'social-login',
  },
  style: {
    'dark-mode': 'dark',
    clean: 'minimal',
    simple: 'minimal',
    'black-and-white': 'monochrome',
    glassmorphism: 'glassy',
    bold: 'colorful',
    vibrant: 'colorful',
    spacious: 'airy',
    compact: 'dense',
  },
  category: {
    finance: 'fintech',
    banking: 'fintech',
    developer: 'dev-tools',
    'developer-tools': 'dev-tools',
    devtools: 'dev-tools',
    ecommerce: 'commerce',
    'e-commerce': 'commerce',
    shopping: 'commerce',
    'artificial-intelligence': 'ai',
    fitness: 'health',
    wellness: 'health',
    entertainment: 'media',
    messaging: 'communication',
    crm: 'sales',
  },
};

/** Levenshtein distance, small inputs only. */
function editDistance(a: string, b: string): number {
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0] ?? 0;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j] ?? 0;
      dp[j] = Math.min(
        (dp[j] ?? 0) + 1,
        (dp[j - 1] ?? 0) + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      prev = tmp;
    }
  }
  return dp[b.length] ?? 0;
}

/**
 * Map a free-form value to the nearest vocabulary slug: exact, synonym, singular/plural, then
 * edit distance at most 2 (and under a third of the length). Null when nothing is close.
 */
export function nearestSlug(kind: VocabKind, raw: string): string | null {
  const s = toSlug(raw);
  if (!s) return null;
  const set = slugSets[kind];
  if (set.has(s)) return s;
  const syn = SYNONYMS[kind][s];
  if (syn) return syn;
  if (s.endsWith('s') && set.has(s.slice(0, -1))) return s.slice(0, -1);
  if (set.has(`${s}s`)) return `${s}s`;
  let best: string | null = null;
  let bestD = Infinity;
  for (const slug of [...set].sort()) {
    const d = editDistance(s, slug);
    if (d < bestD) {
      bestD = d;
      best = slug;
    }
  }
  return best !== null && bestD <= 2 && bestD < s.length / 3 ? best : null;
}
