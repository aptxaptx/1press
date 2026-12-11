/**
 * Which site is the user on? Turns the active tab's URL into the domain 1press keys Taste DNA by.
 * Mirrors normalizeDomain on the web (apps/web/lib/press/validate.ts): lowercase, no www, no port,
 * at least one dot and a letter TLD. Anything else (chrome://, file://, localhost, raw IPs) is not
 * a public website, and the popup says so instead of asking the server.
 */

export type Site =
  { ok: true; domain: string; url: string } | { ok: false; reason: 'empty' | 'scheme' | 'host' };

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

export function parseSite(raw: string | null | undefined): Site {
  const input = (raw ?? '').trim();
  if (!input) return { ok: false, reason: 'empty' };
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return { ok: false, reason: 'host' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false, reason: 'scheme' };
  if (url.username || url.password) return { ok: false, reason: 'host' };
  let host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (host.startsWith('[') || IPV4.test(host)) return { ok: false, reason: 'host' };
  if (host.startsWith('www.')) host = host.slice(4);
  if (!host || host.length > 253) return { ok: false, reason: 'host' };
  const labels = host.split('.');
  if (labels.length < 2 || !labels.every((l) => LABEL.test(l)))
    return { ok: false, reason: 'host' };
  const tld = labels[labels.length - 1] ?? '';
  if (!/^[a-z]{2,63}$/.test(tld)) return { ok: false, reason: 'host' };
  url.hash = '';
  return { ok: true, domain: host, url: url.toString() };
}

/** Links back to 1press for one site. `base` is the 1press origin baked in at build time. */
export function siteLinks(base: string, site: { domain: string; url: string }) {
  const origin = base.replace(/\/+$/, '');
  return {
    api: `${origin}/api/press/dna/${encodeURIComponent(site.domain)}`,
    card: `${origin}/dna/${encodeURIComponent(site.domain)}`,
    save: `${origin}/submit?${new URLSearchParams({ url: site.url })}`,
    home: `${origin}/`,
  };
}
