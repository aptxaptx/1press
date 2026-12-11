import base from './playwright.config';

/** Phase 7 gate: same servers as the mcp lane e2e, tests from e2e/gates. */
export default { ...base, testDir: '../gates', testMatch: /phase7\.spec\.ts/ };
