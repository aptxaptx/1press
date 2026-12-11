/**
 * Discover-lite: the launch seed list from CLAUDE.md section 21. Public pages only (D-22).
 * `paths` are candidates; the seed run skips pages that fail, redirect off-site, or are
 * disallowed by robots.txt, and keeps at most `SEED_PAGES_PER_APP` per app.
 */
export interface SeedApp {
  slug: string;
  name: string;
  url: string;
  category: string;
  description: string;
  platforms: string[];
  /** Candidate public paths, in priority order. */
  paths: string[];
  /** Ordered path sequence for the app's public flow (see flowsFor). */
  flow: { name: string; type: string; paths: string[]; notes: string[] };
}

export const SEED_PAGES_PER_APP = 8;

const COMMON = ['/', '/pricing', '/features', '/product', '/customers', '/changelog', '/about', '/login', '/signup', '/download', '/blog'];

const signupFlow = (pricing = '/pricing', signup = '/signup') => ({
  name: 'Pricing to sign up',
  type: 'sign-up',
  paths: ['/', pricing, signup],
  notes: [
    'The home page states what the product does and points to one primary action.',
    'Pricing compares plans so the visitor can pick one without talking to sales.',
    'The sign-up entry asks for the least possible to start.',
  ],
});

export const SEED_APPS: SeedApp[] = [
  { slug: 'linear', name: 'Linear', url: 'https://linear.app', category: 'productivity', description: 'Issue tracking and product planning for software teams.', platforms: ['web', 'ios', 'android'], paths: ['/', '/pricing', '/features', '/customers', '/changelog', '/method', '/login', '/signup', '/download'], flow: signupFlow() },
  { slug: 'notion', name: 'Notion', url: 'https://www.notion.com', category: 'productivity', description: 'Connected workspace for docs, wikis and projects.', platforms: ['web', 'ios', 'android'], paths: ['/', '/pricing', '/product', '/product/ai', '/templates', '/customers', '/login', '/signup', '/desktop'], flow: signupFlow() },
  { slug: 'things', name: 'Things', url: 'https://culturedcode.com/things/', category: 'productivity', description: 'Personal task manager for Mac, iPhone and iPad.', platforms: ['ios', 'web'], paths: ['/things/', '/things/features/', '/things/support/', '/things/blog/', '/things/mac/', '/things/iphone/'], flow: { name: 'Explore features', type: 'onboarding', paths: ['/things/', '/things/features/', '/things/mac/'], notes: ['The home page shows the app before any words about it.', 'Features are explained one idea at a time with real screens.', 'The platform page ends with a single download action.'] } },
  { slug: 'raycast', name: 'Raycast', url: 'https://www.raycast.com', category: 'dev-tools', description: 'Launcher and productivity tool for Mac.', platforms: ['web'], paths: ['/', '/pro', '/teams', '/store', '/changelog', '/ai', '/pricing', '/blog'], flow: signupFlow('/pricing', '/pro') },
  { slug: 'stripe', name: 'Stripe', url: 'https://stripe.com', category: 'fintech', description: 'Payments infrastructure for the internet.', platforms: ['web', 'ios'], paths: ['/', '/pricing', '/payments', '/billing', '/customers', '/docs', '/login', '/register'], flow: signupFlow('/pricing', '/register') },
  { slug: 'mercury', name: 'Mercury', url: 'https://mercury.com', category: 'fintech', description: 'Banking for startups.', platforms: ['web', 'ios', 'android'], paths: ['/', '/pricing', '/business-banking', '/treasury', '/about', '/blog', '/signup'], flow: signupFlow() },
  { slug: 'revolut', name: 'Revolut', url: 'https://www.revolut.com', category: 'fintech', description: 'Global money app for spending, saving and investing.', platforms: ['web', 'ios', 'android'], paths: ['/', '/our-pricing-plans/', '/business/', '/cards/', '/about-revolut/', '/help/'], flow: signupFlow('/our-pricing-plans/', '/business/') },
  { slug: 'robinhood', name: 'Robinhood', url: 'https://robinhood.com', category: 'fintech', description: 'Commission-free investing app.', platforms: ['web', 'ios', 'android'], paths: ['/us/en/', '/us/en/gold/', '/us/en/about/', '/us/en/support/', '/us/en/invest/', '/login', '/signup'], flow: signupFlow('/us/en/gold/', '/signup') },
  { slug: 'claude', name: 'Claude', url: 'https://claude.com', category: 'ai', description: 'AI assistant by Anthropic.', platforms: ['web', 'ios', 'android'], paths: ['/', '/pricing', '/product/overview', '/product/claude-code', '/download', '/customers', '/solutions', '/login'], flow: signupFlow('/pricing', '/download') },
  { slug: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com', category: 'ai', description: 'AI assistant by OpenAI.', platforms: ['web', 'ios', 'android'], paths: ['/', '/pricing', '/features', '/download', '/overview'], flow: signupFlow('/pricing', '/download') },
  { slug: 'perplexity', name: 'Perplexity', url: 'https://www.perplexity.ai', category: 'ai', description: 'AI answer engine.', platforms: ['web', 'ios', 'android'], paths: ['/', '/pro', '/enterprise', '/hub', '/discover'], flow: signupFlow('/pro', '/enterprise') },
  { slug: 'arc', name: 'Arc', url: 'https://arc.net', category: 'productivity', description: 'Web browser by The Browser Company.', platforms: ['web', 'ios'], paths: ['/', '/max', '/mobile', '/students', '/download', '/gift'], flow: { name: 'Home to download', type: 'onboarding', paths: ['/', '/max', '/download'], notes: ['The home page sells one feeling before any feature.', 'A feature page goes deep on one idea.', 'Download is one button with no form.'] } },
  { slug: 'airbnb', name: 'Airbnb', url: 'https://www.airbnb.com', category: 'travel', description: 'Marketplace for stays and experiences.', platforms: ['web', 'ios', 'android'], paths: ['/', '/host/homes', '/help', '/experiences', '/airbnb-friendly', '/login', '/signup_login'], flow: { name: 'Become a host', type: 'onboarding', paths: ['/', '/host/homes', '/help'], notes: ['Search is the first thing on the page.', 'The host page leads with an earnings estimate.', 'Help is organised by who you are, guest or host.'] } },
  { slug: 'shopify', name: 'Shopify', url: 'https://www.shopify.com', category: 'commerce', description: 'Commerce platform for online stores.', platforms: ['web', 'ios', 'android'], paths: ['/', '/pricing', '/online', '/pos', '/blog', '/login', '/free-trial'], flow: signupFlow('/pricing', '/free-trial') },
  { slug: 'uber', name: 'Uber', url: 'https://www.uber.com', category: 'travel', description: 'Rides, delivery and more.', platforms: ['web', 'ios', 'android'], paths: ['/us/en/', '/us/en/ride/', '/us/en/drive/', '/us/en/business/', '/us/en/about/'], flow: { name: 'Become a driver', type: 'onboarding', paths: ['/us/en/', '/us/en/drive/', '/us/en/business/'], notes: ['The home page asks where you are going right away.', 'The driver page leads with earnings and requirements.', 'Business is a separate path with its own call to action.'] } },
  { slug: 'instagram', name: 'Instagram', url: 'https://www.instagram.com', category: 'social', description: 'Photo and video sharing app.', platforms: ['web', 'ios', 'android'], paths: ['/', '/accounts/emailsignup/', '/about/'], flow: { name: 'Sign up', type: 'sign-up', paths: ['/', '/accounts/emailsignup/', '/about/'], notes: ['Sign in is the whole page.', 'Sign up asks for one identifier first.', 'About explains the product for people without an account.'] } },
  { slug: 'threads', name: 'Threads', url: 'https://www.threads.com', category: 'social', description: 'Text-based conversation app by Instagram.', platforms: ['web', 'ios', 'android'], paths: ['/', '/login'], flow: { name: 'Sign in', type: 'sign-in', paths: ['/', '/login'], notes: ['The public feed is readable without an account.', 'Sign in reuses an Instagram account.'] } },
  { slug: 'discord', name: 'Discord', url: 'https://discord.com', category: 'social', description: 'Voice, video and text chat for communities.', platforms: ['web', 'ios', 'android'], paths: ['/', '/nitro', '/download', '/safety', '/company', '/login', '/register'], flow: signupFlow('/nitro', '/register') },
  { slug: 'vercel', name: 'Vercel', url: 'https://vercel.com', category: 'dev-tools', description: 'Frontend cloud for deploying web apps.', platforms: ['web'], paths: ['/', '/pricing', '/customers', '/changelog', '/templates', '/docs', '/login', '/signup'], flow: signupFlow() },
  { slug: 'github', name: 'GitHub', url: 'https://github.com', category: 'dev-tools', description: 'Platform for building and shipping software.', platforms: ['web', 'ios', 'android'], paths: ['/', '/pricing', '/features', '/features/copilot', '/enterprise', '/login', '/signup'], flow: signupFlow() },
  { slug: 'supabase', name: 'Supabase', url: 'https://supabase.com', category: 'dev-tools', description: 'Postgres development platform.', platforms: ['web'], paths: ['/', '/pricing', '/database', '/customers', '/changelog', '/docs', '/dashboard/sign-in', '/dashboard/sign-up'], flow: signupFlow('/pricing', '/dashboard/sign-up') },
  { slug: 'headspace', name: 'Headspace', url: 'https://www.headspace.com', category: 'health', description: 'Meditation and mental health app.', platforms: ['web', 'ios', 'android'], paths: ['/', '/subscriptions', '/meditation', '/sleep', '/about-us', '/login', '/register'], flow: signupFlow('/subscriptions', '/register') },
  { slug: 'strava', name: 'Strava', url: 'https://www.strava.com', category: 'health', description: 'Social network for athletes.', platforms: ['web', 'ios', 'android'], paths: ['/', '/subscribe', '/features', '/about', '/login', '/register/free'], flow: signupFlow('/subscribe', '/register/free') },
  { slug: 'duolingo', name: 'Duolingo', url: 'https://www.duolingo.com', category: 'education', description: 'Language learning app.', platforms: ['web', 'ios', 'android'], paths: ['/', '/super', '/info', '/approach', '/efficacy', '/register'], flow: signupFlow('/super', '/register') },
];

export { COMMON as COMMON_PATHS };
