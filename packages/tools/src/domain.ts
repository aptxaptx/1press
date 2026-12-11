/**
 * Normalize what a visitor types into a bare, lowercase hostname for /dna/<domain>:
 * "https://www.Stripe.com/pricing?x=1" -> "stripe.com". Returns null for anything that is not a
 * public-looking domain name (IP addresses, localhost, single labels, bad characters).
 */
export function normalizeDomain(input: string): string | null {
  const text = input.trim().toLowerCase();
  if (!text || /\s/.test(text)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//.test(text) ? text : `https://${text}`;
  let host: string;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    host = url.hostname;
  } catch {
    return null;
  }
  host = host.replace(/\.$/, '').replace(/^www\./, '');
  if (host.length > 253) return null;
  const labels = host.split('.');
  if (labels.length < 2) return null;
  for (const label of labels) {
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) return null;
  }
  // The top-level label must not be all digits, which also rules out IPv4 addresses.
  if (/^\d+$/.test(labels[labels.length - 1] ?? '')) return null;
  return host;
}
