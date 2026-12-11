import type { Metadata } from 'next';
import { ToolPage } from '../_components/ToolPage';
import { findTool } from '../_lib/registry';
import { LogoTool } from './LogoTool';

const tool = findTool('logo-starter')!;

export const metadata: Metadata = {
  title: 'Logo starter: wordmarks and simple marks',
  description:
    'Type a name and get monochrome wordmarks and simple marks as SVG. Download the one you like and get a prompt so your AI uses it correctly.',
  alternates: { canonical: tool.href },
};

export default function Page() {
  return (
    <ToolPage tool={tool}>
      <LogoTool />
    </ToolPage>
  );
}
