/**
 * The twenty benchmark briefs (CLAUDE.md section 26, /benchmark). Each brief describes one screen
 * in plain language with fixed content, so every model builds the same thing and only design
 * differs. Briefs are neutral: they name the content and the job, never a style, brand or taste.
 * Changing a brief's content changes the benchmark; bump BRIEFS_VERSION when you do.
 */

export const BRIEFS_VERSION = 1;

export interface Brief {
  slug: string;
  title: string;
  /** Taxonomy screen type slug. */
  screenType: string;
  platform: 'web' | 'mobile';
  /** What the screen is for, in one or two sentences. */
  job: string;
  /** Exact content to use, in order. Models must use it verbatim and add nothing else. */
  content: string[];
}

export const BRIEFS: Brief[] = [
  {
    slug: 'pricing',
    title: 'Pricing page',
    screenType: 'pricing-page',
    platform: 'web',
    job: 'Help a small team choose a plan for a shared task tracker.',
    content: [
      'Product name: Tally',
      'Heading: Simple pricing for teams of any size',
      'Toggle: Monthly / Yearly (save 20%)',
      'Plan Free: $0, up to 3 people, 100 tasks, email support. Button: Start free',
      'Plan Team: $8 per person per month, unlimited tasks, timeline view, priority support. Button: Start trial. Marked: Most popular',
      'Plan Business: $16 per person per month, everything in Team, SSO, audit log, admin roles. Button: Contact sales',
      'Footnote: Prices in USD. Cancel any time.',
    ],
  },
  {
    slug: 'onboarding',
    title: 'Onboarding step',
    screenType: 'onboarding',
    platform: 'mobile',
    job: 'Second of three onboarding steps in a habit app: pick goals.',
    content: [
      'Progress: Step 2 of 3',
      'Heading: What do you want to build?',
      'Subtext: Pick up to three. You can change them later.',
      'Options: Sleep better, Move every day, Read more, Drink water, Meditate, Learn a language',
      'Primary button: Continue',
      'Secondary link: Skip for now',
    ],
  },
  {
    slug: 'dashboard',
    title: 'Analytics dashboard',
    screenType: 'dashboard',
    platform: 'web',
    job: 'Show the owner of an online store how this week went.',
    content: [
      'App name: Shopline',
      'Navigation: Overview, Orders, Products, Customers, Settings',
      'Heading: This week',
      'Metrics: Revenue $12,480 (up 8%), Orders 312 (up 3%), Conversion 2.4% (down 0.2 pts), Returning customers 41%',
      'Chart: Revenue by day, Monday to Sunday: 1520, 1710, 1630, 1890, 2140, 1980, 1610',
      'Table Recent orders with columns Order, Customer, Total, Status: #1042 Maya Chen $84.00 Paid; #1041 Jonas Weber $129.50 Shipped; #1040 Ana Lima $42.00 Refunded; #1039 Sam Ito $210.00 Paid',
    ],
  },
  {
    slug: 'settings',
    title: 'Account settings',
    screenType: 'settings',
    platform: 'web',
    job: 'Let a person update their profile and notification preferences.',
    content: [
      'Sections: Profile, Notifications, Security, Billing',
      'Profile fields: Name (Maya Chen), Email (maya@example.com), Time zone (Europe/Lisbon)',
      'Notifications toggles: Weekly summary (on), Mentions (on), Product updates (off)',
      'Primary button: Save changes',
      'Danger zone: Delete account, with the note "This removes your data for good."',
    ],
  },
  {
    slug: 'checkout',
    title: 'Checkout',
    screenType: 'checkout',
    platform: 'web',
    job: 'Let a buyer pay for one item quickly and with confidence.',
    content: [
      'Item: Linen throw blanket, Sand, quantity 1, $68.00',
      'Shipping: $6.00. Tax: $5.92. Total: $79.92',
      'Fields: Email, Card number, Expiry, CVC, Name on card, Country, Postal code',
      'Primary button: Pay $79.92',
      'Note: Free returns within 30 days.',
    ],
  },
  {
    slug: 'sign-in',
    title: 'Sign in',
    screenType: 'sign-in',
    platform: 'web',
    job: 'Let a returning user sign in to a notes app.',
    content: [
      'App name: Margin',
      'Heading: Welcome back',
      'Buttons: Continue with Google, Continue with GitHub',
      'Divider: or',
      'Field: Email. Primary button: Send magic link',
      'Footer: New here? Create an account',
    ],
  },
  {
    slug: 'landing-hero',
    title: 'Landing page hero',
    screenType: 'landing-page',
    platform: 'web',
    job: 'The top of a landing page for a calendar scheduling tool.',
    content: [
      'Product name: Slotwise',
      'Navigation: Product, Pricing, Docs, Sign in',
      'Heading: Book meetings without the back and forth',
      'Subtext: Share one link. People pick a time that works for both of you.',
      'Primary button: Get started free. Secondary link: See how it works',
      'Proof line: Used by 4,000 teams',
    ],
  },
  {
    slug: 'empty-state',
    title: 'Empty state',
    screenType: 'empty-state',
    platform: 'web',
    job: 'A project list with no projects yet.',
    content: [
      'Page title: Projects',
      'Heading: No projects yet',
      'Body: Projects keep related tasks together. Create one to get started.',
      'Primary button: New project',
      'Secondary link: Import from CSV',
    ],
  },
  {
    slug: 'search-results',
    title: 'Search results',
    screenType: 'search-results',
    platform: 'web',
    job: 'Show results for a query in a recipe site.',
    content: [
      'Search field value: lentil soup',
      'Filters: Under 30 minutes, Vegetarian, Vegan, One pot',
      'Result count: 24 recipes',
      'Results: Red lentil soup, 25 min, 4.8 stars; Lentil and spinach soup, 35 min, 4.6 stars; Smoky lentil stew, 50 min, 4.7 stars; Lemony lentil soup, 30 min, 4.5 stars',
    ],
  },
  {
    slug: 'profile',
    title: 'Public profile',
    screenType: 'profile',
    platform: 'mobile',
    job: 'A runner’s public profile in a fitness app.',
    content: [
      'Name: Ana Lima. Handle: @analima. Location: Porto',
      'Stats: 412 runs, 3,280 km, 41 followers',
      'Primary button: Follow',
      'Recent activity: Morning run 8.2 km 41:10; Easy recovery 5.0 km 29:45; Long run 18.4 km 1:42:03',
    ],
  },
  {
    slug: 'chat',
    title: 'AI chat',
    screenType: 'chat',
    platform: 'web',
    job: 'A conversation with an AI assistant inside a writing app.',
    content: [
      'Sidebar: New chat; Today: Trip plan, Cover letter; Earlier: Book notes',
      'User message: Can you shorten this paragraph to two sentences?',
      'Assistant message: Here is a shorter version: "We moved to Lisbon in spring. The light and the people made it home within weeks."',
      'Input placeholder: Message the assistant',
      'Primary button: Send',
    ],
  },
  {
    slug: 'mobile-feed',
    title: 'Mobile feed',
    screenType: 'feed',
    platform: 'mobile',
    job: 'The home feed of a book club app.',
    content: [
      'Tabs: Home, Clubs, Search, Profile',
      'Post 1: Sam Ito finished "The Left Hand of Darkness". 5 stars. "Slow start, worth it." 12 likes',
      'Post 2: Maya Chen started "Piranesi". 3 likes',
      'Post 3: Club "Sunday Readers" meets tomorrow at 18:00. Button: RSVP',
    ],
  },
  {
    slug: 'inbox',
    title: 'Email inbox',
    screenType: 'inbox',
    platform: 'web',
    job: 'A focused email inbox for a small business owner.',
    content: [
      'Folders: Inbox (12), Starred, Sent, Archive',
      'Messages: Jonas Weber, "Invoice #2291", "Thanks, paid today.", 09:12; Lisbon Print Co, "Proofs ready", "Two options attached.", 08:40; Ana Lima, "Workshop dates", "Does the 14th still work?", Yesterday',
      'Primary button: Compose',
    ],
  },
  {
    slug: 'form',
    title: 'Long form',
    screenType: 'form',
    platform: 'web',
    job: 'A job application form.',
    content: [
      'Heading: Apply for Product Designer',
      'Fields: Full name, Email, Portfolio URL, Years of experience (select: 0-2, 3-5, 6+), Why this role? (text area, 500 characters)',
      'Checkbox: I agree to the privacy policy',
      'Primary button: Submit application',
      'Validation example: Portfolio URL shows the error "Enter a full link, starting with https://"',
    ],
  },
  {
    slug: 'data-table',
    title: 'Data table',
    screenType: 'table',
    platform: 'web',
    job: 'A team member list in an admin console.',
    content: [
      'Heading: Members (6)',
      'Primary button: Invite member',
      'Columns: Name, Email, Role, Last active',
      'Rows: Maya Chen, maya@example.com, Owner, Today; Jonas Weber, jonas@example.com, Admin, Yesterday; Ana Lima, ana@example.com, Member, 3 days ago; Sam Ito, sam@example.com, Member, 1 week ago; Lee Park, lee@example.com, Member, Never; Ravi Rao, ravi@example.com, Billing, 2 weeks ago',
      'Row action: More (opens Change role, Remove)',
    ],
  },
  {
    slug: 'product-detail',
    title: 'Product detail',
    screenType: 'product-page',
    platform: 'web',
    job: 'A product page in a small ceramics shop.',
    content: [
      'Product: Stoneware mug, 350 ml',
      'Price: $32.00',
      'Options: Color Oat, Slate, Moss',
      'Primary button: Add to cart',
      'Details: Handmade in Porto. Dishwasher safe. Each piece varies slightly.',
      'Shipping: Ships in 2 to 4 days.',
    ],
  },
  {
    slug: 'error-404',
    title: 'Not found page',
    screenType: 'error',
    platform: 'web',
    job: 'A 404 page in a documentation site.',
    content: [
      'Heading: Page not found',
      'Body: The page may have moved. Try searching the docs.',
      'Search field placeholder: Search docs',
      'Primary button: Go to docs home',
    ],
  },
  {
    slug: 'notifications',
    title: 'Notifications',
    screenType: 'notifications',
    platform: 'mobile',
    job: 'A notifications list in a project app.',
    content: [
      'Heading: Notifications. Link: Mark all as read',
      'Items: Maya mentioned you in "Launch plan" (2 min ago, unread); Jonas assigned you "Fix sign-in bug" (1 h ago, unread); Ana completed "Write release notes" (Yesterday); Weekly summary is ready (Monday)',
      'Empty filter tab: Unread (2), All',
    ],
  },
  {
    slug: 'cancel-subscription',
    title: 'Cancel subscription',
    screenType: 'cancel-flow',
    platform: 'web',
    job: 'Let a person cancel a subscription honestly and quickly.',
    content: [
      'Heading: Cancel your Plus plan?',
      'Body: You keep Plus until 31 January. After that you move to Free.',
      'Reasons (optional, single choice): Too expensive, Not using it enough, Missing a feature, Other',
      'Primary button: Cancel plan',
      'Secondary button: Keep Plus',
    ],
  },
  {
    slug: 'file-upload',
    title: 'File upload',
    screenType: 'upload',
    platform: 'web',
    job: 'Upload receipts to an expense tool.',
    content: [
      'Heading: Add receipts',
      'Drop zone: Drop files here or browse. PDF, JPG or PNG, up to 10 MB each',
      'Uploaded: lunch-oct-12.jpg, 1.2 MB, done; taxi-oct-13.pdf, 240 KB, uploading 60%; hotel.png, 14 MB, error: File is over 10 MB',
      'Primary button: Submit 1 receipt',
    ],
  },
];

export function getBrief(slug: string): Brief | undefined {
  return BRIEFS.find((b) => b.slug === slug);
}

/** The prompt every model gets. Identical across models; with1press adds only the context block. */
export function briefPrompt(brief: Brief, context?: string): string {
  return [
    `Build this ${brief.platform === 'mobile' ? 'mobile app screen (390px wide)' : 'web page (1440px wide)'} as one self-contained HTML file with inline CSS. No external assets, images, fonts or scripts.`,
    `Screen: ${brief.title}. ${brief.job}`,
    'Use exactly this content, in this order, and add no other copy:',
    ...brief.content.map((c) => `- ${c}`),
    context ? `\nDesign reference from 1press (follow it):\n${context}` : '',
    '\nReturn only the HTML.',
  ]
    .filter(Boolean)
    .join('\n');
}
