import { defineConfig, devices } from '@playwright/test';

/** Tools lane e2e (phase 8). Expects the lane dev server on 3004. Run: npx playwright test -c tools/playwright.config.ts */
export default defineConfig({
  testDir: '..',
  testMatch: [/gates\/phase8\.spec\.ts$/, /\/e2e\/tools\/[^/]+\.spec\.ts$/],
  timeout: 60_000,
  fullyParallel: false,
  workers: 2,
  reporter: [['list']],
  use: { baseURL: process.env.BASE_URL || 'http://localhost:3004', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
});
