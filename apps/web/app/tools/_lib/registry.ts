import type { ToolId } from '@1press/tools/types';

export interface ToolMeta {
  id: ToolId;
  name: string;
  summary: string;
  runs: 'Browser' | 'Browser + AI' | 'Server' | 'Browser + server';
  /** Some tools live on their own route. */
  href: string;
}

/** The ten free tools of CLAUDE.md section 16, in the order shown on /tools. */
export const TOOLS: ToolMeta[] = [
  {
    id: 'color-palette',
    name: 'Color palette',
    summary:
      'One brand color to light and dark ramps, neutrals, semantic colors and a contrast grid.',
    runs: 'Browser',
    href: '/tools/color-palette',
  },
  {
    id: 'contrast-checker',
    name: 'Contrast checker',
    summary: 'WCAG AA and AAA for any pair, with the nearest passing color.',
    runs: 'Browser',
    href: '/tools/contrast-checker',
  },
  {
    id: 'type-scale',
    name: 'Type scale',
    summary: 'Font pairing, a modular scale and line heights, previewed on real UI.',
    runs: 'Browser',
    href: '/tools/type-scale',
  },
  {
    id: 'spacing-radius',
    name: 'Spacing and radius',
    summary: 'A 4 or 8px grid with radius, shadow and motion tokens.',
    runs: 'Browser',
    href: '/tools/spacing-radius',
  },
  {
    id: 'icon-picker',
    name: 'Icon picker',
    summary: 'Lucide, Phosphor and Heroicons at one size and stroke.',
    runs: 'Browser',
    href: '/tools/icon-picker',
  },
  {
    id: 'logo-starter',
    name: 'Logo starter',
    summary: 'Wordmarks and simple marks from a name, monochrome first.',
    runs: 'Browser + AI',
    href: '/tools/logo-starter',
  },
  {
    id: 'screenshot-to-tokens',
    name: 'Screenshot to tokens',
    summary: 'Palette and color roles guessed from an image.',
    runs: 'Browser',
    href: '/tools/screenshot-to-tokens',
  },
  {
    id: 'taste-dna',
    name: 'Taste DNA',
    summary: "Any website's palette, type, rhythm and a one-line taste summary.",
    runs: 'Server',
    href: '/tools/taste-dna',
  },
  {
    id: 'taste-checker',
    name: 'Taste checker',
    summary: 'Score code against the taste standard, with roast mode and a fix prompt.',
    runs: 'Browser + server',
    href: '/check',
  },
  {
    id: 'system-exporter',
    name: 'System exporter',
    summary: 'Combine tool outputs into one design system in every export format.',
    runs: 'Browser',
    href: '/tools/system-exporter',
  },
];

export function findTool(id: string): ToolMeta | undefined {
  return TOOLS.find((t) => t.id === id);
}
