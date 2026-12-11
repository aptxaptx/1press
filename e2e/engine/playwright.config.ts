import { defineConfig, devices } from '@playwright/test';

/** Engine lane e2e (staff pages). Expects the lane dev server on 3001 and the lane database. */
export default defineConfig({
  testDir: '..',
  testMatch: [/\/e2e\/engine\/[^/]+\.spec\.ts$/, /\/e2e\/gates\/phase4\.spec\.ts$/],
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: process.env.BASE_URL || 'http://localhost:3001', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
});
