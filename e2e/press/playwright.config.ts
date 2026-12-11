import { defineConfig, devices } from '@playwright/test';

/**
 * Press lane e2e (phases 2 and 3). Expects the lane dev server on 3003, the press worker running,
 * and the fixture site from apps/workers/test/press/fixtures/site on 127.0.0.1:4599 with
 * PRESS_ALLOW_HOSTS=127.0.0.1 and PRESS_DNA_BASE_URL=http://127.0.0.1:4599/ (docs/lanes/press.md).
 */
export default defineConfig({
  testDir: '..',
  testMatch: [/e2e\/press\/[^/]+\.spec\.ts$/, /e2e\/gates\/phase[23]\.spec\.ts$/],
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: process.env.BASE_URL || 'http://localhost:3003', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
});
