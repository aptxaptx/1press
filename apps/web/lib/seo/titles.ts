/** Title and canonical rules for screen pages (P5-02, P5-06). Pure, unit-tested. */

/** Path of a captured page, for telling apart two pages of the same type ("/pricing/teams"). */
export function pagePath(pageUrl: string | null): string | null {
  if (!pageUrl) return null;
  try {
    const u = new URL(pageUrl);
    const p = u.pathname.replace(/\/+$/, '');
    return p && p !== '' ? p : null;
  } catch {
    return null;
  }
}

/** "Stripe pricing page" or, when the page has a path, "Stripe pricing page at /pricing/teams". */
export function screenTitle(appName: string, type: string, pageUrl: string | null): string {
  const base = `${appName} ${type}`;
  const path = pagePath(pageUrl);
  return path ? `${base} at ${path.length > 48 ? `${path.slice(0, 47)}…` : path}` : base;
}

/**
 * The capture that represents a page in search: light theme, widest viewport. Every other
 * viewport and theme of the same page canonicalizes to it, so variants never compete.
 */
export function canonicalVariant<T extends { id: string; viewport: number | null; theme: string }>(
  variants: readonly T[],
  fallbackId: string,
): string {
  const light = variants.filter((v) => v.theme === 'light');
  const pool = light.length ? light : variants;
  const best = [...pool].sort((a, b) => (b.viewport ?? 0) - (a.viewport ?? 0))[0];
  return best?.id ?? fallbackId;
}
