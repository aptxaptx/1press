/** /dna: look up the Taste DNA of any public website. A plain GET form, so it works without JavaScript. */
import type { Metadata } from 'next';
import { RecentList } from '@/components/press/RecentList';
import { recentDna } from '@/lib/press/dna';
import { normalizeDomain } from '@/lib/press/validate';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Taste DNA: the colors, fonts and spacing of any website',
  description:
    'Paste any public website and get its palette, type, rhythm and a one-line taste summary as a shareable card.',
  alternates: { canonical: '/dna' },
};

const EXAMPLES = ['stripe.com', 'linear.app', 'vercel.com', 'arc.net'];

export default async function DnaLookup({
  searchParams,
}: {
  searchParams: Promise<{ site?: string | string[] }>;
}) {
  const sp = await searchParams;
  const recent = await recentDna().catch(() => []);
  const raw = (Array.isArray(sp.site) ? sp.site[0] : sp.site)?.trim() ?? '';
  let error: string | null = null;
  if (raw) {
    const check = normalizeDomain(raw);
    error = check.ok
      ? null
      : 'That does not look like a public website. Try something like stripe.com.';
  }
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>What is the taste of any website?</h1>
        <p className={styles.lede}>
          Paste a site. We measure its palette, type and rhythm and sum up its taste in one line.
        </p>
      </header>
      <form action="/dna/go" method="get" className={styles.form} noValidate>
        <label htmlFor="dna-site" className={styles.label}>
          Website
        </label>
        <div className={styles.row}>
          <input
            id="dna-site"
            name="site"
            type="text"
            inputMode="url"
            autoComplete="url"
            placeholder="stripe.com"
            defaultValue={raw.slice(0, 253)}
            className={styles.input}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'dna-error' : undefined}
            required
          />
          <button type="submit" className={styles.button}>
            Read its taste
          </button>
        </div>
        {error ? (
          <p id="dna-error" className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </form>
      <p className={styles.examples}>
        Try{' '}
        {EXAMPLES.map((d, i) => (
          <span key={d}>
            <a href={`/dna/${d}`}>{d}</a>
            {i < EXAMPLES.length - 1 ? ', ' : '.'}
          </span>
        ))}
      </p>
      <RecentList
        title="Recent cards"
        items={recent.map((r) => ({ href: `/dna/${r.domain}`, label: r.domain, meta: r.summary }))}
      />
    </div>
  );
}
