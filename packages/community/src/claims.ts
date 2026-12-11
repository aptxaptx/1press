/**
 * Claiming (CLAUDE.md section 15, P6-10). A designer or company proves they own the domain of an
 * Explorer-captured app or pattern, by a DNS TXT record or a sign-in email on that domain; a
 * curator then approves with approve_claim(), and pulls credit the claimant from then on.
 */
import { randomBytes } from 'node:crypto';
import { resolveTxt as dnsResolveTxt } from 'node:dns/promises';

export type ClaimItemType = 'app' | 'pattern';
export type ClaimMethod = 'dns' | 'email';
export type ClaimStatus = 'pending' | 'verified' | 'approved' | 'rejected';

export const TXT_PREFIX = '1press-verify=';

/** Random proof token: 32 lowercase hex characters (128 bits). */
export function claimToken(): string {
  return randomBytes(16).toString('hex');
}

/** The TXT record value the claimant adds to their domain. */
export function expectedTxtRecord(token: string): string {
  return `${TXT_PREFIX}${token}`;
}

/** Lowercase host without "www." for a URL or bare domain; null when it is not a public name. */
export function domainOf(url: string): string | null {
  const raw = url.trim();
  if (!raw) return null;
  let host: string;
  try {
    host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`).hostname;
  } catch {
    return null;
  }
  host = host.toLowerCase().replace(/\.$/, '');
  if (host.startsWith('www.')) host = host.slice(4);
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host) || host.includes('..')) return null;
  return host;
}

/**
 * True when the email's domain is the claimed domain or one of its subdomains.
 * "a@design.stripe.com" matches "stripe.com"; "a@notstripe.com" and "a@stripe.com.evil.io" do not.
 */
export function emailMatchesDomain(email: string, domain: string): boolean {
  const parts = email.trim().toLowerCase().split('@');
  if (parts.length !== 2 || !parts[0]) return false;
  const host = (parts[1] ?? '').replace(/\.$/, '');
  const d = domainOf(domain);
  if (!d || !/^[a-z0-9.-]+$/.test(host)) return false;
  return host === d || host.endsWith(`.${d}`);
}

/**
 * The domain to prove: the credit domain when the app lives on it or a subdomain of it (an app at
 * app.linear.app credited to linear.app proves linear.app), otherwise the app's own host.
 */
export function claimDomain(appUrl: string, creditUrl: string | null): string | null {
  const host = domainOf(appUrl);
  const credit = creditUrl ? domainOf(creditUrl) : null;
  if (host && credit && (host === credit || host.endsWith(`.${credit}`))) return credit;
  return host;
}

export type TxtResolver = (domain: string) => Promise<string[][]>;

export interface DnsProofResult {
  ok: boolean;
  /** The records found, joined per record, for the claimant's troubleshooting view. */
  records: string[];
  error?: string;
}

/**
 * Look for "1press-verify=<token>" in the TXT records of the domain (or of _1press.<domain>).
 * The resolver is injectable for tests; DNS failures count as "not found", never as proof.
 */
export async function checkDnsProof(
  domain: string,
  token: string,
  resolveTxt: TxtResolver = dnsResolveTxt,
): Promise<DnsProofResult> {
  const d = domainOf(domain);
  if (!d) return { ok: false, records: [], error: 'invalid domain' };
  if (!/^[a-f0-9]{16,64}$/.test(token)) return { ok: false, records: [], error: 'invalid token' };
  const want = expectedTxtRecord(token);
  const records: string[] = [];
  let lastError: string | undefined;
  for (const name of [d, `_1press.${d}`]) {
    try {
      const rows = await resolveTxt(name);
      for (const chunks of rows) records.push(chunks.join(''));
    } catch (e) {
      lastError =
        (e as { code?: string }).code ?? (e instanceof Error ? e.message : 'lookup failed');
    }
  }
  const ok = records.some((r) => r.trim() === want);
  return ok || records.length > 0 || !lastError
    ? { ok, records }
    : { ok, records, error: lastError };
}
