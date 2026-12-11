import type { Metadata } from 'next';
import Link from 'next/link';
import { CodeBlock } from '@1press/ui';
import { Prose } from '@/components/page/Prose';

export const metadata: Metadata = {
  title: 'CLI',
  description: 'Search 1press, pull design systems and taste-check UI files from the terminal.',
  alternates: { canonical: '/docs/cli' },
};

export default function DocsCliPage() {
  return (
    <Prose
      title="1press CLI"
      lede="Terminal access to the same library. MIT-licensed npm package; no sign-up for public items."
      updated="2026-12-11"
      sections={[
        {
          id: 'install',
          title: 'Install',
          body: (
            <CodeBlock
              label="npx"
              language="bash"
              code={`npx 1press search dark pricing page with yearly toggle
npx 1press pull linear-inspired
npx 1press check app/page.tsx`}
            />
          ),
        },
        {
          id: 'commands',
          title: 'Commands',
          body: (
            <ul>
              <li>
                <code>search</code> — screens, patterns or systems
              </li>
              <li>
                <code>pattern</code> — print a tool-tuned prompt (pipe to your clipboard)
              </li>
              <li>
                <code>pull</code> — write tokens.css and a CLAUDE.md section between{' '}
                <code>&lt;!-- 1press:start --&gt;</code> markers
              </li>
              <li>
                <code>check</code> — score files; <code>--min 70</code> for CI
              </li>
              <li>
                <code>press</code> — queue a Press my app run when the API is configured
              </li>
            </ul>
          ),
        },
        {
          id: 'agents',
          title: 'With agents',
          body: (
            <p>
              Prefer the <Link href="/docs/mcp">MCP</Link> inside Claude, Cursor and ChatGPT. Use
              the CLI in shells, hooks and CI. Pair with the <Link href="/docs/skills">Skill</Link>{' '}
              so the agent knows when to call which command.
            </p>
          ),
        },
        {
          id: 'source',
          title: 'From this repo',
          body: (
            <CodeBlock
              label="packages/cli"
              language="bash"
              code={`pnpm --filter 1press build
node packages/cli/dist/cli.js search pricing`}
            />
          ),
        },
      ]}
    />
  );
}
