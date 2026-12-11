/**
 * Taste drills (CLAUDE.md section 17): two versions of a small piece of UI, pick the better one,
 * see why. Drills are data, not screenshots: the web app renders each `spec` with its own CSS,
 * so drills stay crisp, themeable and easy to add. Values are token-like: hex colors and px.
 */

export interface DrillButton {
  label: string;
  variant: 'primary' | 'secondary' | 'ghost';
  /** Background for primary, text color for secondary and ghost. */
  color: string;
}

export interface DrillTypeLine {
  text: string;
  size: number;
  weight: number;
  color: string;
  lineHeight?: number;
}

export type DrillSpec =
  | {
      kind: 'button-row';
      buttons: DrillButton[];
      gap: number;
      align: 'start' | 'end' | 'space-between';
      height: number;
      radius: number;
    }
  | { kind: 'type-stack'; lines: DrillTypeLine[]; gap: number; maxWidth?: number }
  | {
      kind: 'card';
      title: string;
      body: string;
      action?: string;
      padding: number;
      radius: number;
      background: string;
      border: string | null;
      shadow: 'none' | 'soft' | 'heavy';
      titleSize: number;
      bodySize: number;
    }
  | {
      kind: 'form-field';
      label: string;
      placeholder: string;
      labelPosition: 'above' | 'inside-only';
      labelGap: number;
      helper?: string;
      error?: string;
      height: number;
      border: string;
    }
  | {
      kind: 'list-row';
      rows: { title: string; detail?: string; meta?: string }[];
      rowHeight: number;
      dividers: boolean;
      titleWeight: number;
      metaColor: string;
      iconSize: number;
    }
  | {
      kind: 'color-pair';
      text: string;
      foreground: string;
      background: string;
      size: number;
      weight: number;
    };

export type DrillKind = DrillSpec['kind'];

export interface DrillVariant {
  label: string;
  spec: DrillSpec;
}

export interface Drill {
  id: string;
  /** Lesson key (track/slug) the drill practises; "why" links there. */
  principle: string;
  prompt: string;
  a: DrillVariant;
  b: DrillVariant;
  better: 'a' | 'b';
  why: string;
}

const INK = '#1c1b3a';
const MUTED = '#5d5b7a';
const LINE = '#e3e1f0';
const SURFACE = '#ffffff';
const ACCENT = '#5b45e0';

export const DRILLS: Drill[] = [
  {
    id: 'one-primary-action',
    principle: 'foundations/visual-hierarchy',
    prompt: 'Which dialog footer makes the next step clearer?',
    a: {
      label: 'Two filled buttons',
      spec: {
        kind: 'button-row',
        gap: 8,
        align: 'end',
        height: 44,
        radius: 10,
        buttons: [
          { label: 'Cancel', variant: 'primary', color: '#c2413a' },
          { label: 'Save changes', variant: 'primary', color: ACCENT },
        ],
      },
    },
    b: {
      label: 'One filled, one quiet',
      spec: {
        kind: 'button-row',
        gap: 8,
        align: 'end',
        height: 44,
        radius: 10,
        buttons: [
          { label: 'Cancel', variant: 'ghost', color: INK },
          { label: 'Save changes', variant: 'primary', color: ACCENT },
        ],
      },
    },
    better: 'b',
    why: 'One primary action per view. When both buttons shout, people have to read both to decide; a quiet Cancel lets Save lead.',
  },
  {
    id: 'heading-contrast',
    principle: 'foundations/visual-hierarchy',
    prompt: 'Which section header is easier to scan?',
    a: {
      label: 'Size and weight differ',
      spec: {
        kind: 'type-stack',
        gap: 4,
        lines: [
          { text: 'Billing', size: 20, weight: 600, color: INK },
          {
            text: 'Manage your plan, invoices and payment method.',
            size: 14,
            weight: 400,
            color: MUTED,
          },
        ],
      },
    },
    b: {
      label: 'Nearly the same',
      spec: {
        kind: 'type-stack',
        gap: 4,
        lines: [
          { text: 'Billing', size: 16, weight: 500, color: INK },
          {
            text: 'Manage your plan, invoices and payment method.',
            size: 15,
            weight: 500,
            color: INK,
          },
        ],
      },
    },
    better: 'a',
    why: 'Hierarchy needs a clear step. A 16px heading over 15px text in the same weight and color reads as one block.',
  },
  {
    id: 'type-scale-steps',
    principle: 'foundations/typography',
    prompt: 'Which article header uses type more carefully?',
    a: {
      label: 'Many close sizes',
      spec: {
        kind: 'type-stack',
        gap: 6,
        lines: [
          { text: 'Product update', size: 13, weight: 700, color: ACCENT },
          { text: 'Faster search across every screen', size: 27, weight: 800, color: INK },
          { text: 'Results now load in under 100 ms.', size: 17, weight: 300, color: MUTED },
          { text: 'March 4 · 3 min read', size: 12, weight: 500, color: MUTED },
        ],
      },
    },
    b: {
      label: 'Three sizes, two weights',
      spec: {
        kind: 'type-stack',
        gap: 8,
        lines: [
          {
            text: 'Faster search across every screen',
            size: 28,
            weight: 600,
            color: INK,
            lineHeight: 1.1,
          },
          {
            text: 'Results now load in under 100 ms.',
            size: 16,
            weight: 400,
            color: INK,
            lineHeight: 1.6,
          },
          { text: 'March 4 · 3 min read', size: 14, weight: 400, color: MUTED },
        ],
      },
    },
    better: 'b',
    why: 'A small type scale with two weights gives each line a clear job. Four sizes and four weights in four lines look busy without adding meaning.',
  },
  {
    id: 'line-length',
    principle: 'foundations/typography',
    prompt: 'Which paragraph is easier to read?',
    a: {
      label: 'Full width',
      spec: {
        kind: 'type-stack',
        gap: 0,
        maxWidth: 1100,
        lines: [
          {
            text: 'Design tokens store each decision once, so a change to the accent color or the spacing scale reaches every screen that uses it without a search and replace across the codebase.',
            size: 16,
            weight: 400,
            color: INK,
            lineHeight: 1.6,
          },
        ],
      },
    },
    b: {
      label: 'About 65 characters',
      spec: {
        kind: 'type-stack',
        gap: 0,
        maxWidth: 560,
        lines: [
          {
            text: 'Design tokens store each decision once, so a change to the accent color or the spacing scale reaches every screen that uses it without a search and replace across the codebase.',
            size: 16,
            weight: 400,
            color: INK,
            lineHeight: 1.6,
          },
        ],
      },
    },
    better: 'b',
    why: 'Lines of 45 to 75 characters are easiest to follow. Very long lines make the eye lose its place on the way back to the start.',
  },
  {
    id: 'muted-text-contrast',
    principle: 'platforms/accessibility',
    prompt: 'Which helper text can more people read?',
    a: {
      label: 'Light gray',
      spec: {
        kind: 'color-pair',
        text: 'Last edited 2 hours ago',
        foreground: '#b4b2c8',
        background: SURFACE,
        size: 14,
        weight: 400,
      },
    },
    b: {
      label: 'Muted ink',
      spec: {
        kind: 'color-pair',
        text: 'Last edited 2 hours ago',
        foreground: MUTED,
        background: SURFACE,
        size: 14,
        weight: 400,
      },
    },
    better: 'b',
    why: 'Secondary text still has to pass 4.5:1. The light gray is about 2:1 on white; the muted ink is above 6:1 and still reads as secondary.',
  },
  {
    id: 'accent-on-dark',
    principle: 'foundations/color',
    prompt: 'Which link color works on the dark surface?',
    a: {
      label: 'Light theme violet',
      spec: {
        kind: 'color-pair',
        text: 'View all screens',
        foreground: ACCENT,
        background: '#1d1c38',
        size: 16,
        weight: 500,
      },
    },
    b: {
      label: 'Lifted violet',
      spec: {
        kind: 'color-pair',
        text: 'View all screens',
        foreground: '#8f7dff',
        background: '#1d1c38',
        size: 16,
        weight: 500,
      },
    },
    better: 'b',
    why: 'An accent tuned for a light canvas is too dark on a dark one. Each theme needs its own step of the ramp, chosen for contrast.',
  },
  {
    id: 'label-above-field',
    principle: 'interaction/forms',
    prompt: 'Which email field holds up better once someone starts typing?',
    a: {
      label: 'Placeholder as label',
      spec: {
        kind: 'form-field',
        label: 'Work email',
        placeholder: 'Work email',
        labelPosition: 'inside-only',
        labelGap: 0,
        height: 44,
        border: LINE,
      },
    },
    b: {
      label: 'Label above',
      spec: {
        kind: 'form-field',
        label: 'Work email',
        placeholder: 'name@company.com',
        labelPosition: 'above',
        labelGap: 6,
        helper: 'We send a sign-in link, no password needed.',
        height: 44,
        border: '#8a88a6',
      },
    },
    better: 'b',
    why: 'A placeholder disappears as soon as someone types, and it is often too faint to pass contrast. A visible label stays put.',
  },
  {
    id: 'error-message',
    principle: 'interaction/feedback',
    prompt: 'Which error helps the person fix the problem?',
    a: {
      label: 'Specific',
      spec: {
        kind: 'form-field',
        label: 'Password',
        placeholder: '',
        labelPosition: 'above',
        labelGap: 6,
        error: 'Use at least 12 characters. You have 8.',
        height: 44,
        border: '#c2413a',
      },
    },
    b: {
      label: 'Generic',
      spec: {
        kind: 'form-field',
        label: 'Password',
        placeholder: '',
        labelPosition: 'above',
        labelGap: 6,
        error: 'Invalid input.',
        height: 44,
        border: '#c2413a',
      },
    },
    better: 'a',
    why: 'Good feedback says what went wrong and how to fix it, next to the field. "Invalid input" makes people guess.',
  },
  {
    id: 'grouping-by-space',
    principle: 'principles/gestalt',
    prompt: 'Which settings list groups its rows more clearly?',
    a: {
      label: 'Space and light dividers',
      spec: {
        kind: 'list-row',
        rowHeight: 56,
        dividers: true,
        titleWeight: 500,
        metaColor: MUTED,
        iconSize: 20,
        rows: [
          { title: 'Notifications', detail: 'Email and push', meta: 'On' },
          { title: 'Appearance', detail: 'Light, dark or system', meta: 'System' },
          { title: 'Language', detail: 'Used across the app', meta: 'English' },
        ],
      },
    },
    b: {
      label: 'Cramped, no structure',
      spec: {
        kind: 'list-row',
        rowHeight: 32,
        dividers: false,
        titleWeight: 400,
        metaColor: INK,
        iconSize: 12,
        rows: [
          { title: 'Notifications', detail: 'Email and push', meta: 'On' },
          { title: 'Appearance', detail: 'Light, dark or system', meta: 'System' },
          { title: 'Language', detail: 'Used across the app', meta: 'English' },
        ],
      },
    },
    better: 'a',
    why: 'Proximity and a clear row rhythm tell the eye where one item ends. At 32px with no dividers, titles, details and values blur together, and the rows are too short to tap.',
  },
  {
    id: 'card-restraint',
    principle: 'foundations/spacing',
    prompt: 'Which card feels calmer?',
    a: {
      label: 'Heavy shadow, tight padding',
      spec: {
        kind: 'card',
        title: 'Weekly breakdown',
        body: 'How a banking app made transfers feel safe.',
        action: 'Read',
        padding: 8,
        radius: 4,
        background: SURFACE,
        border: '#1c1b3a',
        shadow: 'heavy',
        titleSize: 20,
        bodySize: 16,
      },
    },
    b: {
      label: 'Soft border, room to breathe',
      spec: {
        kind: 'card',
        title: 'Weekly breakdown',
        body: 'How a banking app made transfers feel safe.',
        action: 'Read',
        padding: 24,
        radius: 16,
        background: SURFACE,
        border: LINE,
        shadow: 'none',
        titleSize: 20,
        bodySize: 16,
      },
    },
    better: 'b',
    why: 'Cards on a page need separation, not decoration. Generous padding on the 4px grid and a light border do the job; a dark border plus a heavy shadow adds noise.',
  },
  {
    id: 'conventional-placement',
    principle: 'principles/laws-of-ux',
    prompt: 'Which wizard footer matches what people expect?',
    a: {
      label: 'Back left, Continue right',
      spec: {
        kind: 'button-row',
        gap: 8,
        align: 'space-between',
        height: 44,
        radius: 10,
        buttons: [
          { label: 'Back', variant: 'secondary', color: INK },
          { label: 'Continue', variant: 'primary', color: ACCENT },
        ],
      },
    },
    b: {
      label: 'Continue left, Back right',
      spec: {
        kind: 'button-row',
        gap: 8,
        align: 'space-between',
        height: 44,
        radius: 10,
        buttons: [
          { label: 'Continue', variant: 'primary', color: ACCENT },
          { label: 'Back', variant: 'secondary', color: INK },
        ],
      },
    },
    better: 'a',
    why: "Jakob's law: people bring habits from other products. In left-to-right languages, forward sits on the right; swapping it causes mistaken clicks.",
  },
  {
    id: 'ai-default-gradient',
    principle: 'ai-era/ai-default-look',
    prompt: 'Which hero heading looks designed for this product?',
    a: {
      label: 'Gradient and hype',
      spec: {
        kind: 'type-stack',
        gap: 8,
        lines: [
          { text: 'NEW · AI-POWERED', size: 12, weight: 700, color: '#a855f7' },
          { text: 'The future of invoicing is here', size: 56, weight: 800, color: '#7c3aed' },
          {
            text: 'Invoices, reimagined for the modern team.',
            size: 20,
            weight: 400,
            color: '#6b7280',
          },
        ],
      },
    },
    b: {
      label: 'Plain and specific',
      spec: {
        kind: 'type-stack',
        gap: 12,
        lines: [
          {
            text: 'Send an invoice in two minutes',
            size: 40,
            weight: 500,
            color: INK,
            lineHeight: 1.1,
          },
          {
            text: 'Create, send and track invoices. Clients pay by card or bank transfer.',
            size: 16,
            weight: 400,
            color: MUTED,
            lineHeight: 1.6,
          },
        ],
      },
    },
    better: 'b',
    why: 'The default AI look is an eyebrow label, purple text, a vague promise and a gray subhead. A specific claim in calm type says more and looks like a real product.',
  },
];

/** Find a drill by id. */
export function findDrill(id: string): Drill | undefined {
  return DRILLS.find((d) => d.id === id);
}

/** Drills that practise one lesson. */
export function drillsForLesson(lessonKey: string): Drill[] {
  return DRILLS.filter((d) => d.principle === lessonKey);
}
