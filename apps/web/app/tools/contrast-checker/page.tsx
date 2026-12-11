import type { Metadata } from 'next';
import { ToolPage } from '../_components/ToolPage';
import { findTool } from '../_lib/registry';
import { ContrastTool } from './ContrastTool';

const tool = findTool('contrast-checker')!;

export const metadata: Metadata = {
  title: 'Contrast checker',
  description:
    'Check WCAG AA and AAA contrast for any text and background pair and get the nearest passing color.',
  alternates: { canonical: tool.href },
};

export default function Page() {
  return (
    <ToolPage tool={tool}>
      <ContrastTool />
    </ToolPage>
  );
}
