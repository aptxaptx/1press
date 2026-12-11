import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface Recorded {
  method: string;
  path: string;
  query: URLSearchParams;
  headers: IncomingMessage['headers'];
  body: unknown;
}

export type Handler = (req: Recorded) => {
  status?: number;
  body: unknown;
  headers?: Record<string, string>;
};

const SITE = 'https://1press.com';
const credit = { text: 'Linear (linear.app), auto-captured by 1press' };

const FILENAMES: Record<string, string> = {
  css: 'tokens.css',
  json: 'tokens.json',
  tailwind: 'tailwind.config.js',
  shadcn: 'globals.css',
  'react-native': 'theme.ts',
  figma: 'figma-tokens.json',
  'claude-md': 'CLAUDE.md',
  cursorrules: '.cursorrules',
};

export function systemExport(slug: string, format: string, version = 3) {
  const url = `${SITE}/s/${slug}`;
  const line = `Linear-inspired v${version} from 1press: ${url} (${credit.text})`;
  const content =
    format === 'claude-md'
      ? `## Design system: Linear-inspired (v${version})\n\nFrom 1press: ${url}\n${credit.text}\n\n### Tokens\n\n- color.accent: #5e6ad2\n`
      : format === 'css'
        ? `/* ${line} */\n:root {\n  --color-accent: #5e6ad2;\n}\n`
        : `// ${line}\nexport default { accent: '#5e6ad2' };\n`;
  return {
    id: '00000000-0000-0000-0000-000000000001',
    slug,
    name: 'Linear-inspired',
    version,
    version_id: '00000000-0000-0000-0000-000000000002',
    format,
    filename: FILENAMES[format] ?? 'tokens.css',
    content,
    prompt: 'Use calm surfaces.',
    rules: [],
    url,
    credit,
  };
}

export const notFound = {
  status: 404,
  body: { error: { code: 'not_found', message: 'Not found' } },
};

/** Default routes: a small, faithful copy of the /v1 API. */
export function defaultHandler(state: { systemVersion: number; pressPolls: number }): Handler {
  return (req) => {
    const p = req.path;
    if (req.method === 'GET' && p === '/v1/search') {
      const q = req.query.get('q') ?? '';
      if (q === 'nothing') return { body: { items: [], total: 0 } };
      return {
        body: {
          items: [
            {
              id: 's1',
              title: 'Linear pricing',
              app: { name: 'Linear', slug: 'linear' },
              screen_type: 'pricing-page',
              platform: 'web',
              theme: 'dark',
              thumbnail_url: `${SITE}/t/1.webp`,
              url: `${SITE}/screens/s1`,
              credit,
              pattern: { slug: 'linear-pricing' },
            },
            {
              id: 's2',
              title: null,
              app: { name: 'Stripe', slug: 'stripe' },
              screen_type: 'checkout',
              platform: 'web',
              theme: 'light',
              thumbnail_url: `${SITE}/t/2.webp`,
              url: `${SITE}/screens/s2`,
              credit: { text: 'Stripe (stripe.com), auto-captured by 1press' },
              pattern: null,
            },
          ],
          total: 42,
        },
      };
    }
    if (req.method === 'GET' && p === '/v1/patterns') {
      return {
        body: {
          items: [
            {
              slug: 'linear-pricing',
              title: 'Pricing with a yearly toggle',
              app: { name: 'Linear' },
              screen_type: 'pricing-page',
              why_summary: 'One primary action, calm hierarchy.',
              url: `${SITE}/p/linear-pricing`,
              credit,
            },
          ],
        },
      };
    }
    if (req.method === 'GET' && p.startsWith('/v1/patterns/')) {
      const slug = decodeURIComponent(p.slice('/v1/patterns/'.length));
      if (slug !== 'linear-pricing') return notFound;
      const tool = req.query.get('tool');
      return {
        body: {
          slug,
          title: 'Pricing with a yearly toggle',
          prompt: `Build a pricing page${tool ? ` for ${tool}` : ''}.\n\nFrom 1press: ${SITE}/p/linear-pricing`,
          tokens: {},
          why: [{ point: 'One primary action' }],
          url: `${SITE}/p/linear-pricing`,
          credit,
        },
      };
    }
    if (req.method === 'GET' && p === '/v1/systems') {
      return {
        body: {
          items: [
            {
              slug: 'linear-inspired',
              name: 'Linear-inspired',
              description: 'Calm, dense, violet accent.',
              version: 3,
              url: `${SITE}/s/linear-inspired`,
              credit,
            },
          ],
        },
      };
    }
    if (req.method === 'GET' && p.startsWith('/v1/systems/')) {
      const slug = decodeURIComponent(p.slice('/v1/systems/'.length));
      if (slug !== 'linear-inspired') return notFound;
      return { body: systemExport(slug, req.query.get('format') ?? 'css', state.systemVersion) };
    }
    if (req.method === 'GET' && p === '/v1/me/system') {
      const auth = req.headers.authorization;
      if (!auth)
        return { status: 401, body: { error: { code: 'unauthorized', message: 'Sign in' } } };
      if (auth !== 'Bearer 1p_goodgood_secret') {
        return { status: 401, body: { error: { code: 'unauthorized', message: 'Bad key' } } };
      }
      return { body: systemExport('my-system', req.query.get('format') ?? 'css') };
    }
    if (req.method === 'POST' && p === '/v1/check') {
      const b = req.body as { code: string; roast?: boolean };
      const bad = b.code.includes('🚀');
      return {
        body: {
          score: bad ? 58 : 94,
          marks: bad
            ? [
                {
                  rule: 'emoji-icons',
                  severity: 'medium',
                  title: 'Emoji used as icons',
                  detail: 'Found 1 emoji',
                  fix: 'Use a real icon set.',
                  learn: 'foundations/iconography',
                },
                {
                  rule: 'focus',
                  severity: 'high',
                  title: 'No visible focus',
                  detail: 'Outline removed',
                  fix: 'Add a :focus-visible ring.',
                  learn: 'interaction/states',
                },
              ]
            : [],
          prompt: bad ? 'Improve the design of this UI. It scored 58/100.' : '',
          roast: b.roast
            ? {
                headline: 'A rocket, really?',
                lines: ['The emoji is doing the heavy lifting.'],
                fixes: [],
              }
            : undefined,
          engine: 'basic',
          learn_url: `${SITE}/learn`,
          credit: 'Checked against the 1press taste standard: https://1press.com/standard',
        },
      };
    }
    if (req.method === 'POST' && p === '/v1/press') {
      const b = req.body as { url: string; taste?: string };
      return {
        body: {
          id: b.url.includes('fail')
            ? 'press-fail'
            : b.url.includes('slow')
              ? 'press-slow'
              : 'press-1',
          status: 'queued',
          done: false,
          url: b.url,
          taste: b.taste ?? 'surprise',
          score: null,
          marks: [],
          tokens: {},
          prompt: null,
          result_url: `${SITE}/r/press-1`,
          error: null,
          mode: 'ai',
          note: 'Reprints are inspired by the chosen taste, not affiliated with it.',
        },
      };
    }
    if (req.method === 'GET' && p.startsWith('/v1/press/')) {
      const id = p.slice('/v1/press/'.length);
      state.pressPolls += 1;
      const base = {
        id,
        url: 'https://example.com',
        taste: 'linear',
        tokens: {},
        result_url: `${SITE}/r/${id}`,
        mode: 'ai',
        note: 'Reprints are inspired by the chosen taste, not affiliated with it.',
      };
      if (id === 'press-fail') {
        return {
          body: { ...base, status: 'failed', done: false, error: 'Could not load the page.' },
        };
      }
      if (id === 'press-slow' || state.pressPolls < 3) {
        return { body: { ...base, status: 'capturing', done: false, marks: [] } };
      }
      return {
        body: {
          ...base,
          status: 'done',
          done: true,
          score: 61,
          marks: [{ severity: 'high', title: 'Too many type sizes', fix: 'Use 4 sizes.' }],
          prompt: 'Make the app match Linear. Pressed on 1press: https://1press.com/r/press-1',
        },
      };
    }
    return notFound;
  };
}

export interface MockApi {
  url: string;
  requests: Recorded[];
  state: { systemVersion: number; pressPolls: number };
  /** Replace the handler for the next requests (null restores the default). */
  use(h: Handler | null): void;
  close(): Promise<void>;
}

export async function startMockApi(): Promise<MockApi> {
  const requests: Recorded[] = [];
  const state = { systemVersion: 3, pressPolls: 0 };
  const fallback = defaultHandler(state);
  let handler: Handler = fallback;
  const server: Server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const u = new URL(req.url ?? '/', 'http://localhost');
      const raw = Buffer.concat(chunks).toString('utf8');
      const rec: Recorded = {
        method: req.method ?? 'GET',
        path: u.pathname,
        query: u.searchParams,
        headers: req.headers,
        body: raw ? JSON.parse(raw) : undefined,
      };
      requests.push(rec);
      const r = handler(rec);
      res.writeHead(r.status ?? 200, { 'content-type': 'application/json', ...(r.headers ?? {}) });
      res.end(JSON.stringify(r.body));
    });
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    state,
    use: (h) => {
      handler = h ?? fallback;
    },
    close: () => new Promise((ok) => server.close(() => ok())),
  };
}
