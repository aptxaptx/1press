import type { Metadata } from 'next';
import Link from 'next/link';
import { CodeBlock } from '@1press/ui';
import { CLIENTS, MCP_URL } from '@1press/install';
import { Prose } from '@/components/page/Prose';

export const metadata: Metadata = {
  title: 'MCP server',
  description:
    'Connect the 1press MCP to Claude, ChatGPT, Cursor, VS Code, Codex, Gemini or Windsurf and search real UI from inside your AI.',
  alternates: { canonical: '/docs/mcp' },
};

export default function DocsMcpPage() {
  return (
    <Prose
      title="1press MCP"
      lede="One HTTPS endpoint. Your AI searches real screens, pulls patterns and systems, presses public URLs and taste-checks code — with credit on every result."
      updated="2026-12-11"
      sections={[
        {
          id: 'install',
          title: 'Install in your client',
          body: (
            <>
              <p>
                Public server: <code>{MCP_URL}</code>. Optional API key header{' '}
                <code>Authorization: Bearer 1p_…</code> for higher limits and your workspace system.
                Local development: <code>http://localhost:3002/mcp</code> after{' '}
                <code>cargo run</code> in <code>services/mcp</code>.
              </p>
              {CLIENTS.map((c) => (
                <div key={c.id} style={{ marginTop: 24 }}>
                  <h3>{c.label}</h3>
                  <CodeBlock code={c.mcp} label={`${c.label} · MCP`} />
                </div>
              ))}
              <p>
                Also install the Skill so the agent knows when and how to call these tools:{' '}
                <Link href="/docs/skills">Skill tutorial</Link>.
              </p>
            </>
          ),
        },
        {
          id: 'tools',
          title: 'Tools',
          body: (
            <ul>
              <li>
                <code>search_screens</code> / <code>search_patterns</code> — find real UI
              </li>
              <li>
                <code>get_pattern</code> — tokens, why points, tool-tuned prompt, credit
              </li>
              <li>
                <code>search_systems</code> / <code>get_system</code> / <code>get_my_system</code> —
                export as css, json, tailwind, shadcn, and more
              </li>
              <li>
                <code>get_principle</code> — lesson summary with example patterns
              </li>
              <li>
                <code>press</code> / <code>get_press</code> — score a public URL (confirm first)
              </li>
              <li>
                <code>check_taste</code> — score code; nothing is stored
              </li>
            </ul>
          ),
        },
        {
          id: 'workflow',
          title: 'Suggested workflow',
          body: (
            <ol>
              <li>Search with a concrete query (“pricing page, yearly toggle”).</li>
              <li>
                Call <code>get_pattern</code> with <code>tool</code> set to your editor or builder.
              </li>
              <li>Apply the prompt; keep the credit line in a comment.</li>
              <li>
                Run <code>check_taste</code> on the new files and fix marks.
              </li>
            </ol>
          ),
        },
        {
          id: 'rest',
          title: 'REST mirror',
          body: (
            <p>
              The same capabilities are under <code>/v1</code> with OpenAPI at{' '}
              <code>/v1/openapi.json</code>. See the <Link href="/docs/api">API guide</Link>.
            </p>
          ),
        },
        {
          id: 'source',
          title: 'Run from source',
          body: (
            <>
              <CodeBlock
                label="services/mcp"
                code={`git clone https://github.com/aptxaptx/1press.git
cd 1press/services/mcp
PORT=3002 DATABASE_URL=postgres://postgres@127.0.0.1:54322/onepress cargo run`}
              />
              <p>
                Full notes in the repo: <code>services/mcp/README.md</code>. License: AGPL-3.0.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
