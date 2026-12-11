/**
 * Worker configuration. Reads env once; every external integration is behind `isLive()`
 * with a local mock of the same shape (DECISIONS D-01).
 */
export type Integration = 'anthropic' | 'redis' | 'r2' | 'sentry';

const env = (k: string): string => (process.env[k] ?? '').trim();

export const config = {
  databaseUrl: env('DATABASE_URL') || 'postgres://postgres@127.0.0.1:54322/onepress',
  anthropicKey: env('ANTHROPIC_API_KEY'),
  redis: { url: env('UPSTASH_REDIS_REST_URL'), token: env('UPSTASH_REDIS_REST_TOKEN') },
  r2: {
    accountId: env('R2_ACCOUNT_ID'),
    accessKeyId: env('R2_ACCESS_KEY_ID'),
    secretAccessKey: env('R2_SECRET_ACCESS_KEY'),
    bucket: env('R2_BUCKET'),
    publicBase: env('R2_PUBLIC_BASE'),
  },
  /** Local storage root (gitignored) and the URL prefix the web app serves it under (D-05). */
  storageDir: env('ONEPRESS_STORAGE_DIR') || new URL('../../../storage', import.meta.url).pathname,
  mediaBase: env('ONEPRESS_MEDIA_BASE') || '/media',
  userAgent: '1pressExplorer/0.1 (+https://1press.com/about)',
  /** Minimum gap between requests to one host, ms (D-22). */
  hostGapMs: Number(env('ONEPRESS_HOST_GAP_MS') || 2000),
  models: { tag: 'claude-haiku-5-5', review: 'claude-opus-5-5' },
};

export function isLive(i: Integration): boolean {
  switch (i) {
    case 'anthropic':
      // Product policy: no LLM. Heuristic tagger + template Press only (D-08).
      return false;
    case 'redis':
      return !!(config.redis.url && config.redis.token);
    case 'r2':
      return !!(
        config.r2.accountId &&
        config.r2.accessKeyId &&
        config.r2.secretAccessKey &&
        config.r2.bucket
      );
    case 'sentry':
      return !!env('SENTRY_DSN');
  }
}
