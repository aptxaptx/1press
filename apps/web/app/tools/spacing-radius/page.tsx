import type { Metadata } from 'next';
import { ToolPage } from '../_components/ToolPage';
import { findTool } from '../_lib/registry';
import { SpacingTool } from './SpacingTool';

const tool = findTool('spacing-radius')!;

export const metadata: Metadata = {
  title: 'Spacing and radius',
  description:
    'A 4 or 8px spacing grid with matching radius, shadow and motion tokens, ready to export.',
  alternates: { canonical: tool.href },
};

export default function Page() {
  return (
    <ToolPage tool={tool}>
      <SpacingTool />
    </ToolPage>
  );
}
