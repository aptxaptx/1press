'use client';
/** Waiting state for /dna/[domain]: polls the status endpoint and refreshes when the card is ready. */
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Roller } from './Roller';
import styles from './DnaWaiting.module.css';

export function DnaWaiting({
  domain,
  initialError,
}: {
  domain: string;
  initialError: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState(initialError);

  useEffect(() => {
    if (error) return;
    let stop = false;
    let tries = 0;
    const tick = async () => {
      if (stop) return;
      tries += 1;
      try {
        const res = await fetch(`/api/press/dna/${encodeURIComponent(domain)}`, {
          cache: 'no-store',
        });
        const body = (await res.json()) as { status?: string; error?: string | null };
        if (body.status === 'done') {
          router.refresh();
          return;
        }
        if (body.status === 'failed') {
          setError(body.error ?? 'We could not read that site. Try again later.');
          return;
        }
      } catch {
        /* keep polling; the network may blip */
      }
      if (tries < 90) setTimeout(tick, tries < 10 ? 1000 : 2000);
      else setError('This is taking longer than usual. Refresh in a minute.');
    };
    const t = setTimeout(tick, 800);
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [domain, error, router]);

  return (
    <div className={styles.wrap}>
      <div className={styles.art}>
        <Roller working={!error} label={error ? undefined : `Reading the taste of ${domain}`} />
      </div>
      <div className={styles.text} role="status" aria-live="polite">
        {error ? (
          <>
            <p className={styles.lead}>We could not read {domain}.</p>
            <p className={styles.muted}>{error}</p>
            <a href="/dna" className={styles.link}>
              Try another site
            </a>
          </>
        ) : (
          <>
            <p className={styles.lead}>Reading the taste of {domain}.</p>
            <p className={styles.muted}>
              We visit the home page, measure its colors, type and spacing, and write it up. This
              takes about ten seconds.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
