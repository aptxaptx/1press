import { defineConfig } from '@playwright/test';

/** MCP lane e2e: the official MCP TypeScript client against the Rust service on a seeded database. */
const port = Number(process.env.MCP_E2E_PORT || 3012);
export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.ts/,
  timeout: 60_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${port}` },
  webServer: {
    command: 'bash ./serve.sh',
    url: `http://127.0.0.1:${port}/health`,
    timeout: 300_000,
    reuseExistingServer: false,
    env: { MCP_E2E_PORT: String(port) },
  },
});
