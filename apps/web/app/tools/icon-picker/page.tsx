import type { Metadata } from 'next';
import { ToolPage } from '../_components/ToolPage';
import { findTool } from '../_lib/registry';
import { IconTool } from './IconTool';

const tool = findTool('icon-picker')!;

export const metadata: Metadata = {
  title: 'Icon picker: Lucide, Phosphor and Heroicons',
  description:
    'Search Lucide, Phosphor and Heroicons in one place, set one size and stroke, copy any icon as SVG and get a prompt that keeps your AI on one icon set.',
  alternates: { canonical: tool.href },
};

export default function Page() {
  return (
    <ToolPage tool={tool}>
      <IconTool />
    </ToolPage>
  );
}
