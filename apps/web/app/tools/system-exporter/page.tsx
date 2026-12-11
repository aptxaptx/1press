import type { Metadata } from 'next';
import { ToolPage } from '../_components/ToolPage';
import { findTool } from '../_lib/registry';
import { SystemTool } from './SystemTool';

const tool = findTool('system-exporter')!;

export const metadata: Metadata = {
  title: 'Design system exporter',
  description:
    'Combine your palette, type scale, spacing, icons and logo into one design system and export it as CSS variables, W3C tokens, Tailwind, shadcn, React Native, Figma tokens, CLAUDE.md and .cursorrules.',
  alternates: { canonical: tool.href },
};

export default function Page() {
  return (
    <ToolPage tool={tool}>
      <SystemTool />
    </ToolPage>
  );
}
