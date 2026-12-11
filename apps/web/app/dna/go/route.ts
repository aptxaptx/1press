/** GET /dna/go?site=…: normalize the site and 303 to its Taste DNA page (the /dna form posts here). */
import { normalizeDomain } from '@/lib/press/validate';

export function GET(req: Request) {
  const url = new URL(req.url);
  const site = (url.searchParams.get('site') ?? '').trim().slice(0, 2048);
  const check = normalizeDomain(site);
  const to = check.ok
    ? `/dna/${check.domain}`
    : `/dna?${new URLSearchParams({ site: site.slice(0, 253) })}`;
  return new Response(null, { status: 303, headers: { location: to } });
}
