/**
 * Serve a directory on a random localhost port (press tests and e2e). Paths cannot escape the
 * root; unknown paths return 404. Missing images return a 1x1 PNG so pages load quietly.
 */
import { createServer, type Server } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

export interface FixtureServer {
  url: string;
  port: number;
  server: Server;
  close: () => Promise<void>;
}

export async function serveDir(root: string): Promise<FixtureServer> {
  const base = path.resolve(root);
  const server = createServer(async (req, res) => {
    try {
      const u = new URL(req.url ?? '/', 'http://localhost');
      let file = path.resolve(base, '.' + decodeURIComponent(u.pathname));
      if (!file.startsWith(base)) {
        res.writeHead(403).end();
        return;
      }
      const s = await stat(file).catch(() => null);
      if (s?.isDirectory()) file = path.join(file, 'index.html');
      const body = await readFile(file).catch(() => null);
      const ext = path.extname(file);
      if (!body) {
        if (ext === '.png') {
          res.writeHead(200, { 'content-type': 'image/png' }).end(PIXEL);
          return;
        }
        res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
        return;
      }
      res.writeHead(200, { 'content-type': TYPES[ext] ?? 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(500).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    url: `http://127.0.0.1:${port}/`,
    port,
    server,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

export const FIXTURE_SITE = path.join(
  path.dirname(new URL(import.meta.url).pathname),
  'fixtures',
  'site',
);
