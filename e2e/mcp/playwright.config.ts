import { defineConfig } from '@playwright/test';

/**
 * MCP lane e2e: the official MCP TypeScript client against the Rust service on a seeded
 * database, plus the web app (workspace, OAuth consent) on the lane port against the same data.
 */
const port = Number(process.env.MCP_E2E_PORT || 3012);
const webPort = Number(process.env.MCP_E2E_WEB_PORT || 3002);
const db = 'postgres://postgres@127.0.0.1:54322/onepress_mcp_e2e';
export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.ts/,
  timeout: 90_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${port}` },
  webServer: [
    {
      command: 'bash ./serve.sh',
      url: `http://127.0.0.1:${port}/health`,
      timeout: 300_000,
      reuseExistingServer: false,
      env: { MCP_E2E_PORT: String(port), MCP_E2E_WEB_PORT: String(webPort) },
    },
    {
      command: `npx next dev -p ${webPort}`,
      cwd: '../../apps/web',
      url: `http://127.0.0.1:${webPort}/oauth/consent`,
      timeout: 300_000,
      reuseExistingServer: false,
      env: {
        DATABASE_URL: db,
        MCP_PUBLIC_URL: `http://127.0.0.1:${port}`,
        OAUTH_SHARED_SECRET: 'e2e-oauth-secret',
      },
    },
  ],
});
