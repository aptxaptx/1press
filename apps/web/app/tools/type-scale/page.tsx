import type { Metadata } from 'next';
import { ToolPage } from '../_components/ToolPage';
import { findTool } from '../_lib/registry';
import { TypeScaleTool } from './TypeScaleTool';

const tool = findTool('type-scale')!;

export const metadata: Metadata = {
  title: 'Type scale',
  description:
    'Pick a font pair, a base size and a ratio, and get a modular type scale with line heights, previewed on real UI.',
  alternates: { canonical: tool.href },
};

export default function Page() {
  return (
    <ToolPage tool={tool}>
      <TypeScaleTool />
    </ToolPage>
  );
}
