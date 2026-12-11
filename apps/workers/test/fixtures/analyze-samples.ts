/**
 * Small hand-built PageSamples for the analyze tests: a pricing page (light and dark), a sign-in
 * page and a docs page. Values mimic what the capture sampler records from real pages.
 */
import type { PageSample, StyleSample } from '@1press/taste';

const VP = { width: 1440, height: 900 };

export function el(p: Partial<StyleSample> & { tag: string }): StyleSample {
  return {
    text: '',
    box: { x: 0, y: 0, w: 100, h: 20 },
    fontFamily: '"Inter", ui-sans-serif, system-ui, sans-serif',
    fontSize: 16,
    fontWeight: 400,
    lineHeight: 24,
    letterSpacing: null,
    textTransform: 'none',
    color: 'rgb(28, 27, 58)',
    backgroundColor: 'rgba(0, 0, 0, 0)',
    effectiveBackground: 'rgb(255, 255, 255)',
    backgroundImage: 'none',
    borderRadius: 0,
    boxShadow: 'none',
    margin: [0, 0, 0, 0],
    padding: [0, 0, 0, 0],
    gap: null,
    interactive: false,
    role: null,
    effects: '',
    ...p,
  };
}

interface Theme {
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
}

const LIGHT: Theme = {
  bg: 'rgb(255, 255, 255)',
  surface: 'rgb(246, 245, 252)',
  text: 'rgb(28, 27, 58)',
  muted: 'rgb(93, 91, 122)',
  accent: 'rgb(91, 69, 224)',
  accentText: 'rgb(255, 255, 255)',
};

const DARK: Theme = {
  bg: 'rgb(20, 19, 42)',
  surface: 'rgb(29, 28, 56)',
  text: 'rgb(238, 237, 249)',
  muted: 'rgb(169, 167, 196)',
  accent: 'rgb(143, 125, 255)',
  accentText: 'rgb(20, 19, 42)',
};

function chrome(t: Theme, pageH: number): StyleSample[] {
  return [
    el({
      tag: 'body',
      box: { x: 0, y: 0, w: 1440, h: pageH },
      backgroundColor: t.bg,
      effectiveBackground: t.bg,
    }),
    el({
      tag: 'header',
      box: { x: 0, y: 0, w: 1440, h: 64 },
      effectiveBackground: t.bg,
      padding: [16, 32, 16, 32],
    }),
    el({
      tag: 'nav',
      role: 'navigation',
      box: { x: 32, y: 12, w: 1376, h: 40 },
      effectiveBackground: t.bg,
      gap: 24,
      text: 'Acme Product Pricing Docs Log in Sign up',
    }),
    ...['Product', 'Pricing', 'Docs', 'Log in'].map((txt, i) =>
      el({
        tag: 'a',
        text: txt,
        interactive: true,
        box: { x: 200 + i * 90, y: 22, w: 70, h: 20 },
        color: t.muted,
        effectiveBackground: t.bg,
        fontSize: 14,
      }),
    ),
    el({
      tag: 'a',
      text: 'Sign up',
      interactive: true,
      box: { x: 1300, y: 16, w: 100, h: 36 },
      color: t.accentText,
      backgroundColor: t.accent,
      effectiveBackground: t.bg,
      borderRadius: 18,
      padding: [8, 16, 8, 16],
      fontSize: 14,
      fontWeight: 600,
    }),
    el({
      tag: 'footer',
      role: 'contentinfo',
      box: { x: 0, y: pageH - 200, w: 1440, h: 200 },
      effectiveBackground: t.bg,
      padding: [48, 32, 48, 32],
      text: 'Acme Inc. Terms Privacy',
    }),
    el({
      tag: 'p',
      text: '© 2026 Acme Inc. Terms Privacy Status',
      box: { x: 32, y: pageH - 120, w: 400, h: 20 },
      color: t.muted,
      effectiveBackground: t.bg,
      fontSize: 14,
    }),
  ];
}

function pricingElements(t: Theme): StyleSample[] {
  const plans = [
    { name: 'Free', price: '$0', note: 'per user / month' },
    { name: 'Standard', price: '$8', note: 'per user / month, billed yearly' },
    { name: 'Plus', price: '$14', note: 'per user / month, billed yearly' },
  ];
  const cards = plans.flatMap((p, i) => {
    const x = 160 + i * 384;
    return [
      el({
        tag: 'div',
        text: `${p.name} ${p.price} ${p.note} Get started`,
        box: { x, y: 360, w: 352, h: 420 },
        backgroundColor: t.surface,
        effectiveBackground: t.bg,
        borderRadius: 16,
        boxShadow: 'rgba(28, 27, 58, 0.06) 0px 1px 2px 0px',
        padding: [32, 24, 32, 24],
        gap: 16,
      }),
      el({
        tag: 'h3',
        text: p.name,
        box: { x: x + 24, y: 392, w: 300, h: 28 },
        fontSize: 20,
        fontWeight: 600,
        color: t.text,
        effectiveBackground: t.surface,
        fontFamily: 'Fraunces, Georgia, serif',
        margin: [0, 0, 8, 0],
      }),
      el({
        tag: 'p',
        text: p.price,
        box: { x: x + 24, y: 432, w: 120, h: 48 },
        fontSize: 40,
        fontWeight: 600,
        color: t.text,
        effectiveBackground: t.surface,
      }),
      el({
        tag: 'p',
        text: p.note,
        box: { x: x + 24, y: 488, w: 300, h: 20 },
        fontSize: 14,
        color: t.muted,
        effectiveBackground: t.surface,
        margin: [0, 0, 16, 0],
      }),
      el({
        tag: 'p',
        text: 'Unlimited issues, cycles and projects for small teams.',
        box: { x: x + 24, y: 520, w: 300, h: 48 },
        fontSize: 16,
        color: t.muted,
        effectiveBackground: t.surface,
        margin: [0, 0, 16, 0],
      }),
      el({
        tag: 'button',
        text: 'Get started',
        interactive: true,
        box: { x: x + 24, y: 700, w: 304, h: 44 },
        backgroundColor: t.accent,
        color: t.accentText,
        effectiveBackground: t.surface,
        borderRadius: 10,
        padding: [12, 16, 12, 16],
        fontWeight: 600,
      }),
    ];
  });
  return [
    ...chrome(t, 2200),
    el({
      tag: 'h1',
      text: 'Plans for teams of every size',
      box: { x: 320, y: 160, w: 800, h: 64 },
      fontSize: 56,
      fontWeight: 500,
      color: t.text,
      effectiveBackground: t.bg,
      fontFamily: '"Fraunces", Georgia, serif',
      margin: [0, 0, 16, 0],
    }),
    el({
      tag: 'p',
      text: 'Start free. Upgrade when your team grows. Simple pricing with no surprises at all.',
      box: { x: 420, y: 236, w: 600, h: 52 },
      fontSize: 20,
      color: t.muted,
      effectiveBackground: t.bg,
      margin: [0, 0, 24, 0],
    }),
    el({
      tag: 'div',
      role: 'radiogroup',
      text: 'Monthly Yearly',
      box: { x: 620, y: 300, w: 200, h: 40 },
      backgroundColor: t.surface,
      effectiveBackground: t.bg,
      borderRadius: 9999,
      padding: [4, 4, 4, 4],
      gap: 4,
    }),
    el({
      tag: 'button',
      role: 'radio',
      text: 'Monthly',
      interactive: true,
      box: { x: 624, y: 304, w: 96, h: 32 },
      color: t.muted,
      effectiveBackground: t.surface,
      borderRadius: 16,
      padding: [4, 12, 4, 12],
      fontSize: 14,
    }),
    el({
      tag: 'button',
      role: 'radio',
      text: 'Yearly',
      interactive: true,
      box: { x: 720, y: 304, w: 96, h: 32 },
      color: t.text,
      backgroundColor: t.bg,
      effectiveBackground: t.surface,
      borderRadius: 16,
      padding: [4, 12, 4, 12],
      fontSize: 14,
    }),
    ...cards,
    el({
      tag: 'h2',
      text: 'Frequently asked questions',
      box: { x: 320, y: 1000, w: 800, h: 40 },
      fontSize: 28,
      fontWeight: 500,
      color: t.text,
      effectiveBackground: t.bg,
      fontFamily: 'Fraunces, serif',
      margin: [64, 0, 24, 0],
    }),
    ...[
      'Can I change plans later?',
      'Do you offer discounts for nonprofits?',
      'How does billing work?',
    ].flatMap((q, i) => [
      el({
        tag: 'details',
        text: q,
        box: { x: 320, y: 1080 + i * 72, w: 800, h: 56 },
        effectiveBackground: t.bg,
        padding: [16, 0, 16, 0],
      }),
      el({
        tag: 'summary',
        text: q,
        interactive: true,
        box: { x: 320, y: 1080 + i * 72, w: 800, h: 24 },
        fontSize: 16,
        fontWeight: 600,
        color: t.text,
        effectiveBackground: t.bg,
      }),
    ]),
    ...Array.from({ length: 8 }, (_, i) =>
      el({
        tag: 'p',
        text: 'Every plan includes unlimited members, integrations and an API.',
        box: { x: 320, y: 1400 + i * 32, w: 800, h: 24 },
        color: t.text,
        effectiveBackground: t.bg,
        margin: [0, 0, 8, 0],
      }),
    ),
  ];
}

export function pricingSample(theme: 'light' | 'dark' = 'light'): PageSample {
  const t = theme === 'light' ? LIGHT : DARK;
  return {
    url: 'https://acme.dev/pricing',
    title: 'Pricing | Acme',
    viewport: VP,
    theme,
    elements: pricingElements(t),
    headings: [
      { level: 1, text: 'Plans for teams of every size' },
      { level: 3, text: 'Free' },
      { level: 3, text: 'Standard' },
      { level: 3, text: 'Plus' },
      { level: 2, text: 'Frequently asked questions' },
    ],
    text:
      'Acme Product Pricing Docs Log in Sign up Plans for teams of every size Start free. Upgrade when your team grows. Monthly Yearly ' +
      'Free $0 per user / month Get started Standard $8 per user / month, billed yearly Get started Plus $14 per user / month, billed yearly Get started ' +
      'Frequently asked questions Can I change plans later? Do you offer discounts for nonprofits? How does billing work? © 2026 Acme Inc. Terms Privacy Status',
    focusVisible: true,
    rootVars: { '--color-border': '#e3e1f0', '--radius-card': '16px' },
  };
}

export function signInSample(): PageSample {
  const t = LIGHT;
  return {
    url: 'https://app.acme.dev/login',
    title: 'Log in – Acme',
    viewport: VP,
    theme: 'light',
    elements: [
      el({
        tag: 'body',
        box: { x: 0, y: 0, w: 1440, h: 900 },
        backgroundColor: t.surface,
        effectiveBackground: t.surface,
      }),
      el({
        tag: 'main',
        box: { x: 520, y: 160, w: 400, h: 520 },
        backgroundColor: t.bg,
        effectiveBackground: t.surface,
        borderRadius: 16,
        boxShadow: 'rgba(0, 0, 0, 0.08) 0px 8px 24px 0px',
        padding: [40, 32, 40, 32],
      }),
      el({
        tag: 'h1',
        text: 'Welcome back',
        box: { x: 552, y: 200, w: 336, h: 36 },
        fontSize: 28,
        fontWeight: 600,
        color: t.text,
        effectiveBackground: t.bg,
        margin: [0, 0, 8, 0],
      }),
      el({
        tag: 'p',
        text: 'Log in to your Acme workspace.',
        box: { x: 552, y: 244, w: 336, h: 24 },
        color: t.muted,
        effectiveBackground: t.bg,
        margin: [0, 0, 24, 0],
      }),
      el({
        tag: 'button',
        text: 'Continue with Google',
        interactive: true,
        box: { x: 552, y: 290, w: 336, h: 44 },
        color: t.text,
        backgroundColor: t.bg,
        effectiveBackground: t.bg,
        borderRadius: 10,
        padding: [12, 16, 12, 16],
      }),
      el({
        tag: 'form',
        box: { x: 552, y: 360, w: 336, h: 260 },
        effectiveBackground: t.bg,
        gap: 16,
      }),
      el({
        tag: 'label',
        text: 'Email',
        box: { x: 552, y: 360, w: 336, h: 20 },
        fontSize: 14,
        fontWeight: 600,
        color: t.text,
        effectiveBackground: t.bg,
        margin: [0, 0, 8, 0],
      }),
      el({
        tag: 'input',
        role: 'textbox',
        interactive: true,
        box: { x: 552, y: 388, w: 336, h: 44 },
        effectiveBackground: t.bg,
        backgroundColor: t.bg,
        borderRadius: 10,
        padding: [12, 12, 12, 12],
      }),
      el({
        tag: 'label',
        text: 'Password',
        box: { x: 552, y: 448, w: 336, h: 20 },
        fontSize: 14,
        fontWeight: 600,
        color: t.text,
        effectiveBackground: t.bg,
        margin: [0, 0, 8, 0],
      }),
      el({
        tag: 'input',
        role: 'textbox',
        interactive: true,
        box: { x: 552, y: 476, w: 336, h: 44 },
        effectiveBackground: t.bg,
        backgroundColor: t.bg,
        borderRadius: 10,
        padding: [12, 12, 12, 12],
      }),
      el({
        tag: 'a',
        text: 'Forgot password?',
        interactive: true,
        box: { x: 552, y: 532, w: 140, h: 20 },
        color: t.accent,
        effectiveBackground: t.bg,
        fontSize: 14,
      }),
      el({
        tag: 'button',
        text: 'Log in',
        interactive: true,
        box: { x: 552, y: 568, w: 336, h: 44 },
        color: t.accentText,
        backgroundColor: t.accent,
        effectiveBackground: t.bg,
        borderRadius: 10,
        padding: [12, 16, 12, 16],
        fontWeight: 600,
      }),
      el({
        tag: 'p',
        text: "Don't have an account? Sign up",
        box: { x: 552, y: 640, w: 336, h: 20 },
        color: t.muted,
        effectiveBackground: t.bg,
        fontSize: 14,
      }),
    ],
    headings: [{ level: 1, text: 'Welcome back' }],
    text: "Welcome back Log in to your Acme workspace. Continue with Google Email Password Forgot password? Log in Don't have an account? Sign up",
    focusVisible: true,
    rootVars: {},
  };
}

export function docsSample(): PageSample {
  const t = LIGHT;
  const mono = '"JetBrains Mono", ui-monospace, monospace';
  return {
    url: 'https://acme.dev/docs/getting-started',
    title: 'Getting started – Acme Docs',
    viewport: VP,
    theme: 'light',
    elements: [
      el({
        tag: 'body',
        box: { x: 0, y: 0, w: 1440, h: 3000 },
        backgroundColor: t.bg,
        effectiveBackground: t.bg,
      }),
      el({
        tag: 'header',
        box: { x: 0, y: 0, w: 1440, h: 56 },
        effectiveBackground: t.bg,
        padding: [12, 24, 12, 24],
      }),
      el({
        tag: 'nav',
        role: 'navigation',
        text: 'Docs API Changelog',
        box: { x: 24, y: 8, w: 1392, h: 40 },
        effectiveBackground: t.bg,
      }),
      el({
        tag: 'button',
        role: 'searchbox',
        text: 'Search docs ⌘K',
        interactive: true,
        box: { x: 600, y: 12, w: 240, h: 32 },
        color: t.muted,
        backgroundColor: t.surface,
        effectiveBackground: t.bg,
        borderRadius: 8,
        padding: [4, 12, 4, 12],
        fontSize: 14,
      }),
      el({
        tag: 'aside',
        box: { x: 0, y: 56, w: 280, h: 844 },
        backgroundColor: t.surface,
        effectiveBackground: t.bg,
        padding: [24, 16, 24, 16],
      }),
      ...['Introduction', 'Getting started', 'Installation', 'Configuration', 'API reference'].map(
        (txt, i) =>
          el({
            tag: 'a',
            text: txt,
            interactive: true,
            box: { x: 16, y: 80 + i * 36, w: 248, h: 28 },
            color: i === 1 ? t.accent : t.muted,
            effectiveBackground: t.surface,
            fontSize: 14,
            padding: [4, 8, 4, 8],
            borderRadius: 6,
          }),
      ),
      el({
        tag: 'nav',
        text: 'Docs / Getting started',
        box: { x: 320, y: 80, w: 300, h: 20 },
        color: t.muted,
        effectiveBackground: t.bg,
        fontSize: 14,
      }),
      el({
        tag: 'h1',
        text: 'Getting started',
        box: { x: 320, y: 112, w: 760, h: 44 },
        fontSize: 40,
        fontWeight: 600,
        color: t.text,
        effectiveBackground: t.bg,
        margin: [0, 0, 16, 0],
      }),
      ...Array.from({ length: 6 }, (_, i) =>
        el({
          tag: 'p',
          text: 'Install the Acme CLI, connect your project and run your first build in a few minutes.',
          box: { x: 320, y: 180 + i * 60, w: 760, h: 48 },
          color: t.text,
          effectiveBackground: t.bg,
          margin: [0, 0, 16, 0],
          lineHeight: 26,
        }),
      ),
      el({
        tag: 'h2',
        text: 'Install',
        box: { x: 320, y: 560, w: 760, h: 32 },
        fontSize: 28,
        fontWeight: 600,
        color: t.text,
        effectiveBackground: t.bg,
        margin: [32, 0, 16, 0],
      }),
      el({
        tag: 'pre',
        text: 'npm install -g @acme/cli\nacme login\nacme deploy --prod',
        box: { x: 320, y: 610, w: 760, h: 120 },
        fontFamily: mono,
        fontSize: 14,
        color: t.text,
        backgroundColor: t.surface,
        effectiveBackground: t.bg,
        borderRadius: 8,
        padding: [16, 16, 16, 16],
      }),
      el({
        tag: 'code',
        text: 'acme.config.ts',
        box: { x: 400, y: 760, w: 120, h: 20 },
        fontFamily: mono,
        fontSize: 14,
        color: t.text,
        backgroundColor: t.surface,
        effectiveBackground: t.bg,
        borderRadius: 4,
        padding: [2, 4, 2, 4],
      }),
      el({
        tag: 'p',
        text: 'On this page',
        box: { x: 1140, y: 112, w: 240, h: 20 },
        color: t.muted,
        effectiveBackground: t.bg,
        fontSize: 14,
        fontWeight: 600,
      }),
    ],
    headings: [
      { level: 1, text: 'Getting started' },
      { level: 2, text: 'Install' },
    ],
    text: 'Docs API Changelog Search docs ⌘K Introduction Getting started Installation Configuration API reference Docs / Getting started Getting started Install the Acme CLI, connect your project and run your first build in a few minutes. Install npm install -g @acme/cli acme login acme deploy --prod On this page',
    focusVisible: true,
    rootVars: {},
  };
}
