import type { Metadata } from 'next';
import Link from 'next/link';
import { CodeBlock } from '@1press/ui';
import { Prose } from '@/components/page/Prose';

export const metadata: Metadata = {
  title: 'REST API',
  description:
    'HTTP mirror of the 1press MCP tools: search, patterns, systems, press and taste check.',
  alternates: { canonical: '/docs/api' },
};

export default function DocsApiPage() {
  return (
    <Prose
      title="REST API"
      lede="Same library as the MCP, over plain HTTP. Auth optional; invalid keys are 401, never silently anonymous."
      updated="2026-12-11"
      sections={[
        {
          id: 'base',
          title: 'Base URL',
          body: (
            <>
              <p>
                Production: <code>https://mcp.1press.com</code>. Local:{' '}
                <code>http://localhost:3002</code>. OpenAPI 3.1: <code>GET /v1/openapi.json</code>.
              </p>
              <CodeBlock
                label="Example"
                language="bash"
                code={`curl 'https://mcp.1press.com/v1/search?q=pricing+yearly+toggle&limit=5'
curl -H "Authorization: Bearer 1p_..." \\
  'https://mcp.1press.com/v1/patterns/linear-pricing?tool=cursor'`}
              />
            </>
          ),
        },
        {
          id: 'endpoints',
          title: 'Endpoints',
          body: (
            <ul>
              <li>
                <code>GET /v1/search</code> — screens
              </li>
              <li>
                <code>GET /v1/patterns</code>, <code>GET /v1/patterns/{'{id}'}?tool=</code>
              </li>
              <li>
                <code>GET /v1/systems</code>, <code>GET /v1/systems/{'{id}'}?format=</code>
              </li>
              <li>
                <code>GET /v1/me/system?format=</code> — keyed
              </li>
              <li>
                <code>GET /v1/principles/{'{slug}'}</code>
              </li>
              <li>
                <code>POST /v1/press</code>, <code>GET /v1/press/{'{id}'}</code>
              </li>
              <li>
                <code>POST /v1/check</code> — taste check; body is source, not stored
              </li>
            </ul>
          ),
        },
        {
          id: 'auth',
          title: 'Auth and limits',
          body: (
            <p>
              Send <code>Authorization: Bearer 1p_&lt;prefix&gt;_&lt;secret&gt;</code> or{' '}
              <code>x-api-key</code>. Anonymous callers share a lower per-IP limit; keys and
              accounts get the keyed limit. Over limit → 429 with <code>Retry-After</code>. Create
              keys on <Link href="/me/keys">/me/keys</Link> when signed in.
            </p>
          ),
        },
        {
          id: 'mcp',
          title: 'Prefer MCP for agents',
          body: (
            <p>
              Agents should use the <Link href="/docs/mcp">MCP</Link> so tool schemas and pulls are
              first-class. Use REST for scripts, CI and non-MCP clients. CLI:{' '}
              <Link href="/docs/cli">npx 1press</Link>.
            </p>
          ),
        },
      ]}
    />
  );
}
