/**
 * The HMAC secret for unsubscribe links (D-community-04). Production must set
 * ONEPRESS_UNSUBSCRIBE_SECRET; development falls back to a fixed value so local links work.
 */
export function unsubscribeSecret(env: Record<string, string | undefined> = process.env): string {
  const s = env.ONEPRESS_UNSUBSCRIBE_SECRET;
  if (s) return s;
  if (env.NODE_ENV === 'production') throw new Error('ONEPRESS_UNSUBSCRIBE_SECRET is required');
  return 'dev-only-community-unsubscribe-secret';
}
