/** Paths crawlers must not index (section 25). Used by app/robots.ts and the SEO crawler test. */
export const PRIVATE_PATHS = [
  '/me',
  '/curate',
  '/admin',
  '/api',
  '/auth',
  '/studio',
  '/oauth',
  '/timemachine',
] as const;
