import { defineConfig, devices } from '@playwright/test';

/** Phase 1 gate. Run: cd e2e && npx playwright test -c gates/phase1.config.ts */
export default defineConfig({
  testDir: '.',
  testMatch: /phase1\.spec\.ts$/,
  timeout: 60_000,
  reporter: [['list']],
  use: { baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
});
