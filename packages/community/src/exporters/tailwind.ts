/**
 * Tailwind config export: output for users' projects. 1press itself does not use Tailwind
 * (CLAUDE.md section 28); scripts/no-tailwind.sh skips exporters/ for this reason.
 */
import { parseEasing, type DesignSystem } from '../systems';

const entries = <T>(r: Record<string, T>): [string, T][] => Object.entries(r);
const json = (v: unknown): string => JSON.stringify(v, null, 2);

export function toTailwind(s: DesignSystem, credit: string): string {
  const t = s.tokens;
  const colors: Record<string, unknown> = {};
  for (const [k, v] of entries(t.color.light))
    colors[k] = { DEFAULT: v, dark: t.color.dark[k] ?? v };
  for (const [name, ramp] of entries(t.color.ramps?.light ?? {})) colors[name] = { ...ramp };
  const fontFamily: Record<string, string[]> = {};
  for (const [k, f] of entries(t.type.fonts)) fontFamily[k] = f.stack;
  const fontSize: Record<string, unknown> = {};
  for (const [k, step] of entries(t.type.scale))
    fontSize[k] = [
      `${step.size / 16}rem`,
      { lineHeight: String(step.lineHeight), fontWeight: String(step.weight) },
    ];
  const px = (r: Record<string, number>) =>
    Object.fromEntries(entries(r).map(([k, v]) => [k, `${v}px`]));
  const config = {
    darkMode: 'class',
    theme: {
      extend: {
        colors,
        fontFamily,
        fontSize,
        spacing: px(t.spacing.scale),
        borderRadius: px(t.radius),
        boxShadow: { ...t.shadow },
        transitionDuration: Object.fromEntries(
          entries(t.motion.duration).map(([k, v]) => [k, `${v}ms`]),
        ),
        transitionTimingFunction: Object.fromEntries(
          entries(t.motion.easing).map(([k, v]) => [
            k,
            `cubic-bezier(${(parseEasing(v) ?? [0, 0, 1, 1]).join(', ')})`,
          ]),
        ),
      },
    },
  };
  return [
    `// ${credit}`,
    '// Dark mode: use the -dark shade of each color, e.g. dark:bg-canvas-dark.',
    "/** @type {import('tailwindcss').Config} */",
    `export default ${json(config)};`,
    '',
  ].join('\n');
}
