/**
 * Canonical taxonomy (CLAUDE.md section 10): screen types, UI elements, flow types, styles and
 * categories, seeded into public.taxonomy. Group rows are parents; leaves carry the tags the
 * Explorer writes. The engine vocabulary (apps/workers/src/analyze/vocab.ts) must stay a subset.
 */
import type { Sql } from './index';

export type TaxonomyKind = 'screen_type' | 'ui_element' | 'flow_type' | 'style' | 'category';
type Term = [slug: string, name: string];
type Group = [group: string, terms: Term[]];

export type TaxonomyRow = {
  kind: TaxonomyKind;
  slug: string;
  name: string;
  parent: string | null;
  group: boolean;
};

const SCREEN_TYPES: Group[] = [
  [
    'marketing',
    [
      ['home', 'Home'],
      ['landing', 'Landing page'],
      ['pricing', 'Pricing'],
      ['features', 'Features'],
      ['product', 'Product'],
      ['about', 'About'],
      ['careers', 'Careers'],
      ['job-detail', 'Job detail'],
      ['contact', 'Contact'],
      ['customers', 'Customers'],
      ['case-study', 'Case study'],
      ['integrations', 'Integrations'],
      ['marketplace', 'Marketplace'],
      ['templates', 'Templates'],
      ['download', 'Download'],
      ['enterprise', 'Enterprise'],
      ['comparison', 'Comparison'],
      ['press', 'Press'],
      ['partners', 'Partners'],
      ['waitlist', 'Waitlist'],
      ['blog', 'Blog'],
      ['blog-post', 'Blog post'],
      ['changelog', 'Changelog'],
      ['community', 'Community'],
      ['events', 'Events'],
    ],
  ],
  [
    'auth',
    [
      ['sign-in', 'Sign in'],
      ['sign-up', 'Sign up'],
      ['forgot-password', 'Forgot password'],
      ['verification', 'Verification'],
      ['onboarding', 'Onboarding'],
      ['welcome', 'Welcome'],
    ],
  ],
  [
    'commerce',
    [
      ['checkout', 'Checkout'],
      ['cart', 'Cart'],
      ['payment', 'Payment'],
      ['order-confirmation', 'Order confirmation'],
      ['paywall', 'Paywall'],
      ['catalog', 'Catalog'],
      ['product-detail', 'Product detail'],
      ['billing', 'Billing'],
    ],
  ],
  [
    'app',
    [
      ['dashboard', 'Dashboard'],
      ['analytics', 'Analytics'],
      ['settings', 'Settings'],
      ['account', 'Account'],
      ['profile', 'Profile'],
      ['team', 'Team'],
      ['notifications', 'Notifications'],
      ['inbox', 'Inbox'],
      ['chat', 'Chat'],
      ['feed', 'Feed'],
      ['detail', 'Detail'],
      ['list', 'List'],
      ['calendar', 'Calendar'],
      ['editor', 'Editor'],
      ['file-browser', 'File browser'],
      ['map', 'Map'],
      ['search-results', 'Search results'],
    ],
  ],
  [
    'docs-and-support',
    [
      ['docs', 'Documentation'],
      ['api-reference', 'API reference'],
      ['help-center', 'Help center'],
      ['faq', 'FAQ'],
      ['legal', 'Legal'],
      ['security', 'Security'],
      ['status', 'Status'],
    ],
  ],
  [
    'states',
    [
      ['empty-state', 'Empty state'],
      ['error-404', '404 error'],
      ['error', 'Error'],
      ['other', 'Other'],
    ],
  ],
];

const UI_ELEMENTS: Group[] = [
  [
    'navigation',
    [
      ['navbar', 'Navigation bar'],
      ['sidebar', 'Sidebar navigation'],
      ['footer', 'Footer'],
      ['breadcrumb', 'Breadcrumb'],
      ['pagination', 'Pagination'],
      ['tab-bar', 'Tab bar'],
      ['tabs', 'Tabs'],
      ['segmented-control', 'Segmented control'],
      ['mega-menu', 'Mega menu'],
      ['language-switcher', 'Language switcher'],
      ['theme-toggle', 'Theme toggle'],
      ['command-palette', 'Command palette'],
      ['table-of-contents', 'Table of contents'],
      ['link', 'Link'],
      ['keyboard-shortcut', 'Keyboard shortcut hint'],
    ],
  ],
  [
    'marketing-blocks',
    [
      ['hero', 'Hero'],
      ['pricing-table', 'Pricing table'],
      ['plan-card', 'Plan card'],
      ['billing-toggle', 'Billing toggle'],
      ['feature-comparison', 'Feature comparison table'],
      ['faq', 'FAQ'],
      ['testimonial', 'Testimonial'],
      ['logo-cloud', 'Logo cloud'],
      ['cta-banner', 'Call to action banner'],
      ['announcement-bar', 'Announcement bar'],
      ['newsletter-signup', 'Newsletter signup'],
      ['team-grid', 'Team grid'],
      ['job-list', 'Job list'],
      ['changelog-entry', 'Changelog entry'],
      ['article', 'Article'],
      ['quote', 'Quote'],
      ['review', 'Review'],
      ['rating', 'Rating'],
      ['product-screenshot', 'Product screenshot'],
    ],
  ],
  [
    'overlays',
    [
      ['modal', 'Modal'],
      ['drawer', 'Drawer'],
      ['popover', 'Popover'],
      ['tooltip', 'Tooltip'],
      ['dropdown-menu', 'Dropdown menu'],
      ['context-menu', 'Context menu'],
      ['bottom-sheet', 'Bottom sheet'],
      ['toast', 'Toast'],
      ['alert', 'Alert'],
      ['banner', 'Banner'],
      ['cookie-banner', 'Cookie banner'],
    ],
  ],
  [
    'inputs',
    [
      ['form', 'Form'],
      ['text-input', 'Text input'],
      ['password-input', 'Password input'],
      ['email-input', 'Email input'],
      ['textarea', 'Text area'],
      ['select', 'Select'],
      ['checkbox', 'Checkbox'],
      ['radio', 'Radio buttons'],
      ['toggle', 'Toggle'],
      ['slider', 'Slider'],
      ['stepper', 'Stepper'],
      ['date-picker', 'Date picker'],
      ['time-picker', 'Time picker'],
      ['color-picker', 'Color picker'],
      ['file-upload', 'File upload'],
      ['search-field', 'Search field'],
      ['filter-bar', 'Filter bar'],
      ['sort-control', 'Sort control'],
      ['social-login', 'Social login buttons'],
      ['chat-input', 'Chat input'],
      ['rich-text-editor', 'Rich text editor'],
      ['toolbar', 'Toolbar'],
    ],
  ],
  [
    'actions',
    [
      ['button-primary', 'Primary button'],
      ['button-secondary', 'Secondary button'],
      ['icon-button', 'Icon button'],
      ['floating-action-button', 'Floating action button'],
    ],
  ],
  [
    'data-display',
    [
      ['table', 'Table'],
      ['data-grid', 'Data grid'],
      ['list', 'List'],
      ['card', 'Card'],
      ['card-grid', 'Card grid'],
      ['bento-grid', 'Bento grid'],
      ['stat-card', 'Stat card'],
      ['chart', 'Chart'],
      ['sparkline', 'Sparkline'],
      ['kanban', 'Kanban board'],
      ['timeline', 'Timeline'],
      ['calendar', 'Calendar'],
      ['avatar', 'Avatar'],
      ['avatar-group', 'Avatar group'],
      ['badge', 'Badge'],
      ['tag', 'Tag'],
      ['chip', 'Chip'],
      ['status-indicator', 'Status indicator'],
      ['notification-list', 'Notification list'],
      ['comment-thread', 'Comment thread'],
      ['chat-bubble', 'Chat bubble'],
      ['code-block', 'Code block'],
      ['code-tabs', 'Code tabs'],
      ['divider', 'Divider'],
      ['accordion', 'Accordion'],
    ],
  ],
  [
    'media',
    [
      ['video', 'Video'],
      ['image', 'Image'],
      ['illustration', 'Illustration'],
      ['carousel', 'Carousel'],
      ['gallery', 'Gallery'],
      ['map', 'Map'],
    ],
  ],
  [
    'feedback',
    [
      ['progress-bar', 'Progress bar'],
      ['progress-steps', 'Progress steps'],
      ['spinner', 'Spinner'],
      ['skeleton', 'Skeleton loader'],
      ['empty-state', 'Empty state'],
      ['onboarding-checklist', 'Onboarding checklist'],
    ],
  ],
];

const FLOW_TYPES: Group[] = [
  [
    'account',
    [
      ['sign-up', 'Sign up'],
      ['sign-in', 'Sign in'],
      ['password-reset', 'Password reset'],
      ['email-verification', 'Email verification'],
      ['two-factor-setup', 'Two-factor setup'],
      ['edit-profile', 'Edit profile'],
      ['change-settings', 'Change settings'],
      ['notification-preferences', 'Notification preferences'],
      ['delete-account', 'Delete account'],
      ['data-export', 'Data export'],
      ['permission-request', 'Permission request'],
    ],
  ],
  [
    'activation',
    [
      ['onboarding', 'Onboarding'],
      ['product-tour', 'Product tour'],
      ['first-run-empty-state', 'First-run empty state'],
      ['create-workspace', 'Create workspace'],
      ['create-project', 'Create project'],
      ['invite-teammates', 'Invite teammates'],
      ['connect-integration', 'Connect integration'],
      ['api-key-creation', 'API key creation'],
      ['free-trial', 'Free trial start'],
    ],
  ],
  [
    'money',
    [
      ['checkout', 'Checkout'],
      ['subscription-upgrade', 'Subscription upgrade'],
      ['cancel-subscription', 'Cancel subscription'],
      ['add-payment-method', 'Add payment method'],
      ['send-money', 'Send money'],
      ['order-tracking', 'Order tracking'],
      ['booking', 'Booking a trip'],
      ['book-appointment', 'Book appointment'],
    ],
  ],
  [
    'core-use',
    [
      ['search', 'Search'],
      ['filter-and-sort', 'Filter and sort'],
      ['file-upload', 'File upload'],
      ['share', 'Share'],
      ['chat-with-ai', 'Chat with AI'],
      ['contact-support', 'Contact support'],
      ['feedback', 'Leave feedback'],
    ],
  ],
];

const STYLES: Term[] = [
  ['minimal', 'Minimal'],
  ['dark', 'Dark'],
  ['light', 'Light'],
  ['editorial', 'Editorial'],
  ['playful', 'Playful'],
  ['brutalist', 'Brutalist'],
  ['glassy', 'Glassy'],
  ['corporate', 'Corporate'],
  ['illustrated', 'Illustrated'],
  ['photographic', 'Photographic'],
  ['monochrome', 'Monochrome'],
  ['colorful', 'Colorful'],
  ['gradient', 'Gradient'],
  ['dense', 'Dense'],
  ['airy', 'Airy'],
  ['rounded', 'Rounded'],
  ['sharp', 'Sharp'],
  ['serif', 'Serif type'],
  ['technical', 'Technical'],
  ['retro', 'Retro'],
  ['3d', '3D'],
  ['skeuomorphic', 'Skeuomorphic'],
];

const CATEGORIES: Term[] = [
  ['fintech', 'Fintech'],
  ['dev-tools', 'Developer tools'],
  ['productivity', 'Productivity'],
  ['ai', 'AI'],
  ['design', 'Design'],
  ['social', 'Social'],
  ['commerce', 'Commerce'],
  ['travel', 'Travel'],
  ['health', 'Health and fitness'],
  ['education', 'Education'],
  ['media', 'Media and entertainment'],
  ['crypto', 'Crypto'],
  ['communication', 'Communication'],
  ['analytics', 'Analytics'],
  ['security', 'Security'],
  ['infrastructure', 'Infrastructure'],
  ['marketing', 'Marketing'],
  ['sales', 'Sales and CRM'],
  ['hr', 'HR and recruiting'],
  ['food', 'Food and delivery'],
  ['transport', 'Transport'],
  ['real-estate', 'Real estate'],
  ['music', 'Music'],
  ['news', 'News'],
  ['gaming', 'Gaming'],
  ['government', 'Government'],
  ['nonprofit', 'Nonprofit'],
  ['other', 'Other'],
];

const GROUP_NAMES: Record<string, string> = {
  marketing: 'Marketing',
  auth: 'Sign in and onboarding',
  commerce: 'Commerce',
  app: 'App',
  'docs-and-support': 'Docs and support',
  states: 'States',
  navigation: 'Navigation',
  'marketing-blocks': 'Marketing blocks',
  overlays: 'Overlays',
  inputs: 'Inputs',
  actions: 'Actions',
  'data-display': 'Data display',
  media: 'Media',
  feedback: 'Feedback',
  account: 'Account',
  activation: 'Activation',
  money: 'Money',
  'core-use': 'Core use',
};

/** Group slugs are prefixed so they never collide with leaf tags. */
export const groupSlug = (g: string) => `group-${g}`;

function grouped(kind: TaxonomyKind, groups: Group[]): TaxonomyRow[] {
  return groups.flatMap(([g, terms]) => [
    { kind, slug: groupSlug(g), name: GROUP_NAMES[g] ?? g, parent: null, group: true },
    ...terms.map(([slug, name]) => ({ kind, slug, name, parent: groupSlug(g), group: false })),
  ]);
}

const flat = (kind: TaxonomyKind, terms: Term[]): TaxonomyRow[] =>
  terms.map(([slug, name]) => ({ kind, slug, name, parent: null, group: false }));

export const TAXONOMY: readonly TaxonomyRow[] = [
  ...grouped('screen_type', SCREEN_TYPES),
  ...grouped('ui_element', UI_ELEMENTS),
  ...grouped('flow_type', FLOW_TYPES),
  ...flat('style', STYLES),
  ...flat('category', CATEGORIES),
];

/** Leaf terms (taggable values) of one kind. */
export const taxonomyLeaves = (kind: TaxonomyKind): TaxonomyRow[] =>
  TAXONOMY.filter((t) => t.kind === kind && !t.group);

/** Upsert every term; parents first so parent_id resolves. Safe to run repeatedly. */
export async function seedTaxonomy(sql: Sql): Promise<number> {
  const rows = [...TAXONOMY].sort((a, b) => Number(b.group) - Number(a.group));
  await sql.begin(async (tx) => {
    for (const r of rows) {
      await tx`
        insert into public.taxonomy (kind, slug, name, parent_id)
        values (${r.kind}, ${r.slug}, ${r.name},
          (select id from public.taxonomy where kind = ${r.kind} and slug = ${r.parent}))
        on conflict (kind, slug) do update set name = excluded.name, parent_id = excluded.parent_id`;
    }
  });
  return rows.length;
}
