import type { Metadata } from 'next';
import { ToolPage } from '../_components/ToolPage';
import { findTool } from '../_lib/registry';
import { PaletteTool } from './PaletteTool';

const tool = findTool('color-palette')!;

export const metadata: Metadata = {
  title: 'Color palette generator',
  description:
    'Turn one brand color into light and dark ramps, tinted neutrals and semantic colors, with a contrast check and a prompt for your AI.',
  alternates: { canonical: tool.href },
};

export default function Page() {
  return (
    <ToolPage tool={tool}>
      <PaletteTool />
    </ToolPage>
  );
}
