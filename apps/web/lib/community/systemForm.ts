import {
  REQUIRED_COLOR_ROLES,
  validateSystem,
  type SystemComponent,
  type SystemTokens,
} from '@1press/community/systems';
import type { SystemDraft } from './systems';

/**
 * Editor form model for the design system studio (P6-05). Records become ordered rows so keys can
 * be renamed while typing; numbers stay strings until they are checked. Pure, shared by the
 * client editor and tests.
 */

export interface Row<T> {
  id: string;
  key: string;
  value: T;
}

export interface ColorRow {
  id: string;
  key: string;
  light: string;
  dark: string;
}

export interface FontValue {
  stack: string;
  weight: string;
}

export interface StepValue {
  size: string;
  lineHeight: string;
  weight: string;
  font: string;
}

export interface ComponentRow {
  id: string;
  name: string;
  description: string;
  variants: string;
}

export interface SystemForm {
  name: string;
  description: string;
  colors: ColorRow[];
  ramps: SystemTokens['color']['ramps'] | undefined;
  fonts: Row<FontValue>[];
  scale: Row<StepValue>[];
  spacingBase: string;
  spacing: Row<string>[];
  radius: Row<string>[];
  shadow: Row<string>[];
  durations: Row<string>[];
  easings: Row<string>[];
  components: ComponentRow[];
  rules: { id: string; text: string }[];
  prompt: string;
}

let seq = 0;
export function rowId(): string {
  seq += 1;
  return `r${seq}-${Math.random().toString(36).slice(2, 8)}`;
}

function rows<V, T>(rec: Record<string, V>, map: (v: V) => T): Row<T>[] {
  return Object.entries(rec).map(([key, v]) => ({ id: rowId(), key, value: map(v) }));
}

export function toForm(name: string, description: string, draft: SystemDraft): SystemForm {
  const t = draft.tokens;
  const roles = Array.from(
    new Set([...REQUIRED_COLOR_ROLES, ...Object.keys(t.color.light), ...Object.keys(t.color.dark)]),
  );
  return {
    name,
    description,
    colors: roles.map((key) => ({
      id: rowId(),
      key,
      light: t.color.light[key] ?? '',
      dark: t.color.dark[key] ?? '',
    })),
    ramps: t.color.ramps,
    fonts: rows(t.type.fonts, (f) => ({ stack: f.stack.join(', '), weight: String(f.weight) })),
    scale: rows(t.type.scale, (s) => ({
      size: String(s.size),
      lineHeight: String(s.lineHeight),
      weight: String(s.weight),
      font: s.font ?? 'body',
    })),
    spacingBase: String(t.spacing.base),
    spacing: rows(t.spacing.scale, String),
    radius: rows(t.radius, String),
    shadow: rows(t.shadow, String),
    durations: rows(t.motion.duration, String),
    easings: rows(t.motion.easing, String),
    components: draft.components.map((c) => ({
      id: rowId(),
      name: c.name,
      description: c.description,
      variants: (c.variants ?? []).join(', '),
    })),
    rules: draft.rules.map((text) => ({ id: rowId(), text })),
    prompt: draft.prompt,
  };
}

/** "" stays NaN so the validator reports it instead of silently using 0. */
function n(v: string): number {
  return v.trim() === '' ? Number.NaN : Number(v);
}

function rec<T, V>(
  list: Row<T>[],
  map: (v: T) => V,
  path: string,
  errors: string[],
): Record<string, V> {
  const out: Record<string, V> = {};
  for (const r of list) {
    const key = r.key.trim();
    if (!key) {
      errors.push(`${path}: every row needs a name`);
      continue;
    }
    if (key in out) errors.push(`${path}.${key} is listed twice`);
    out[key] = map(r.value);
  }
  return out;
}

function list(v: string): string[] {
  return v
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}

export interface FormResult {
  draft: SystemDraft;
  errors: string[];
}

/** Build the draft from the form and check it with the same validator the server uses. */
export function fromForm(f: SystemForm): FormResult {
  const errors: string[] = [];
  const light: Record<string, string> = {};
  const dark: Record<string, string> = {};
  for (const c of f.colors) {
    const key = c.key.trim();
    if (!key) {
      errors.push('tokens.color: every color needs a role name');
      continue;
    }
    if (key in light) errors.push(`tokens.color.${key} is listed twice`);
    light[key] = c.light.trim();
    dark[key] = c.dark.trim();
  }
  const fonts = rec(
    f.fonts,
    (v) => ({ stack: list(v.stack), weight: n(v.weight) }),
    'tokens.type.fonts',
    errors,
  );
  const scale = rec(
    f.scale,
    (v) => ({
      size: n(v.size),
      lineHeight: n(v.lineHeight),
      weight: n(v.weight),
      ...(v.font && v.font !== 'body' ? { font: v.font } : {}),
    }),
    'tokens.type.scale',
    errors,
  );
  const tokens: SystemTokens = {
    color: { light, dark, ...(f.ramps ? { ramps: f.ramps } : {}) },
    type: { fonts, scale },
    spacing: { base: n(f.spacingBase), scale: rec(f.spacing, n, 'tokens.spacing.scale', errors) },
    radius: rec(f.radius, n, 'tokens.radius', errors),
    shadow: rec(f.shadow, (v) => v.trim(), 'tokens.shadow', errors),
    motion: {
      duration: rec(f.durations, n, 'tokens.motion.duration', errors),
      easing: rec(f.easings, (v) => v.trim(), 'tokens.motion.easing', errors),
    },
  };
  const components: SystemComponent[] = f.components.map((c) => {
    const variants = list(c.variants);
    return {
      name: c.name.trim(),
      description: c.description.trim(),
      ...(variants.length ? { variants } : {}),
    };
  });
  const draft: SystemDraft = {
    tokens,
    components,
    rules: f.rules.map((r) => r.text.trim()).filter(Boolean),
    prompt: f.prompt,
  };
  const check = validateSystem({
    slug: 'draft',
    name: f.name,
    ...(f.description.trim() ? { description: f.description.trim() } : {}),
    version: 1,
    ...draft,
    credit: {},
  });
  return { draft, errors: [...errors, ...check.errors] };
}

/** Editor sections, matched to validator paths so each shows its own errors. */
export const FORM_SECTIONS = [
  { id: 'details', label: 'Details', match: (e: string) => /^(name|description)\b/.test(e) },
  { id: 'colors', label: 'Colors', match: (e: string) => e.startsWith('tokens.color') },
  {
    id: 'type',
    label: 'Type',
    match: (e: string) => e.startsWith('tokens.type'),
  },
  {
    id: 'space',
    label: 'Spacing and radius',
    match: (e: string) => e.startsWith('tokens.spacing') || e.startsWith('tokens.radius'),
  },
  {
    id: 'effects',
    label: 'Shadow and motion',
    match: (e: string) => e.startsWith('tokens.shadow') || e.startsWith('tokens.motion'),
  },
  { id: 'components', label: 'Components', match: (e: string) => e.startsWith('components') },
  { id: 'rules', label: 'Rules', match: (e: string) => e.startsWith('rules') },
  { id: 'prompt', label: 'Master prompt', match: (e: string) => e.startsWith('prompt') },
] as const;

export function errorsFor(
  section: (typeof FORM_SECTIONS)[number]['id'],
  errors: string[],
): string[] {
  const s = FORM_SECTIONS.find((x) => x.id === section);
  return s ? errors.filter((e) => s.match(e)) : [];
}
