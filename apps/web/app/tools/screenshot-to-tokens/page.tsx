import type { Metadata } from 'next';
import { ToolPage } from '../_components/ToolPage';
import { findTool } from '../_lib/registry';
import { ScreenshotTool } from './ScreenshotTool';

const tool = findTool('screenshot-to-tokens')!;

export const metadata: Metadata = {
  title: 'Screenshot to design tokens',
  description:
    'Drop a screenshot of any app or site and get its main colors, a guess at each color role, a full palette and a prompt for your AI.',
  alternates: { canonical: tool.href },
};

export default function Page() {
  return (
    <ToolPage tool={tool}>
      <ScreenshotTool />
    </ToolPage>
  );
}
