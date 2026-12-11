/**
 * /dna/[domain]: the Taste DNA card for any public website (P2-09, section 16 and 26): palette,
 * type, rhythm, a one-line taste summary, the nearest built-in taste and a taste score.
 * Cached in taste_dna for 7 days; a missing or stale card queues a capture.
 */
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { getBuiltinTaste } from '@1press/taste/press/index';
import { DnaWaiting } from '@/components/press/DnaWaiting';
import { ensureDna, getDna, readPalette, readRhythm, readType, type DnaRow } from '@/lib/press/dna';
import { siteOrigin } from '@/lib/press/site';
import { scoreVerdict, normalizeDomain } from '@/lib/press/validate';
import styles from './page.module.css';

type Params = { params: Promise<{ domain: string }> };

async function canonical(raw: string): Promise<string> {
  const check = normalizeDomain(raw);
  if (!check.ok) notFound();
  if (check.domain !== raw) permanentRedirect(`/dna/${check.domain}`);
  return check.domain;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { domain: raw } = await params;
  const check = normalizeDomain(raw);
  if (!check.ok) return { title: 'Not found', robots: { index: false, follow: false } };
  const domain = check.domain;
  const row = await getDna(domain);
  const ready = row?.status === 'done' || !!row?.captured_at;
  const origin = await siteOrigin();
  const title = `The taste of ${domain}: colors, fonts and spacing`;
  const description = ready
    ? `${row?.summary ?? ''} The palette, type scale and rhythm of ${domain}, measured by 1press.`.trim()
    : `The palette, type scale and rhythm of ${domain}, measured by 1press.`;
  const image = {
    url: `${origin}/dna/${domain}/card`,
    width: 1200,
    height: 628,
    alt: `Taste DNA card for ${domain}`,
  };
  return {
    title,
    description,
    alternates: { canonical: `/dna/${domain}` },
    robots: ready ? undefined : { index: false, follow: true },
    openGraph: { title, description, url: `/dna/${domain}`, images: ready ? [image] : undefined },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ready ? [image] : undefined,
    },
  };
}

function hasData(row: DnaRow | null): boolean {
  return !!row && !!row.captured_at && readPalette(row.palette).length > 0;
}

export default async function DnaPage({ params }: Params) {
  const { domain: raw } = await params;
  const domain = await canonical(raw);
  const found = await ensureDna(domain);

  if (!found || !hasData(found)) {
    const row = found;
    return (
      <div className={styles.page}>
        <header className={styles.header}>
          <h1 className={styles.title}>
            The taste of <span className={styles.domain}>{domain}</span>
          </h1>
        </header>
        {row ? (
          <DnaWaiting domain={domain} initialError={row.status === 'failed' ? row.error : null} />
        ) : (
          <p className={styles.lede}>
            We are reading a lot of sites right now. Try {domain} again in a few minutes.
          </p>
        )}
      </div>
    );
  }

  const row = found;
  const palette = readPalette(row.palette);
  const type = readType(row.type);
  const rhythm = readRhythm(row.rhythm);
  const pill =
    typeof row.rhythm === 'object' &&
    row.rhythm !== null &&
    (row.rhythm as { pill?: unknown }).pill === true;
  const nearest = row.taste_id ? getBuiltinTaste(row.taste_id) : null;
  const head = type.fonts.find((f) => f.role === 'head') ?? type.fonts[0];
  const body = type.fonts.find((f) => f.role === 'body') ?? type.fonts[1] ?? head;
  const origin = await siteOrigin();
  const shareUrl = `${origin}/dna/${domain}`;
  const xHref = `https://x.com/intent/post?${new URLSearchParams({
    text: `What's the taste of ${domain}? ${row.summary}`,
    url: shareUrl,
  })}`;
  const linkedinHref = `https://www.linkedin.com/sharing/share-offsite/?${new URLSearchParams({ url: shareUrl })}`;
  const pressHref = nearest ? `/press?${new URLSearchParams({ taste: nearest.id })}` : '/press';
  const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(row.captured_at!),
  );

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>The taste of {domain}</h1>
        <p className={styles.summary}>{row.summary}</p>
        <p className={styles.meta}>
          Measured from the public home page on {date}. Shown for study, credited to {domain}.
        </p>
      </header>

      <div className={styles.grid}>
        <section className={styles.panel} aria-labelledby="dna-palette">
          <h2 id="dna-palette" className={styles.h2}>
            Palette
          </h2>
          <ul className={styles.swatches}>
            {palette.map((c) => (
              <li key={c.hex + (c.label ?? '')} className={styles.swatch}>
                <span className={styles.chip} style={{ background: c.hex }} aria-hidden="true" />
                <span className={styles.role}>{c.label ?? 'Color'}</span>
                <code className={styles.hex}>{c.hex}</code>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.panel} aria-labelledby="dna-type">
          <h2 id="dna-type" className={styles.h2}>
            Type
          </h2>
          <dl className={styles.facts}>
            {head ? (
              <div>
                <dt>Headlines</dt>
                <dd>
                  {head.family}
                  {head.weights[0] ? ` ${head.weights[0]}` : ''}
                </dd>
              </div>
            ) : null}
            {body ? (
              <div>
                <dt>Body</dt>
                <dd>
                  {body.family}
                  {body.weights[0] ? ` ${body.weights[0]}` : ''}
                </dd>
              </div>
            ) : null}
            {type.sizes.length ? (
              <div>
                <dt>Sizes</dt>
                <dd>{type.sizes.map((s) => `${s}`).join(', ')} px</dd>
              </div>
            ) : null}
            {type.weights.length ? (
              <div>
                <dt>Weights</dt>
                <dd>{type.weights.join(', ')}</dd>
              </div>
            ) : null}
          </dl>
        </section>

        <section className={styles.panel} aria-labelledby="dna-rhythm">
          <h2 id="dna-rhythm" className={styles.h2}>
            Rhythm
          </h2>
          <dl className={styles.facts}>
            <div>
              <dt>Spacing grid</dt>
              <dd>{rhythm.grid ? `${rhythm.grid}px` : 'No clear grid'}</dd>
            </div>
            {rhythm.radius ? (
              <div>
                <dt>Corner radius</dt>
                <dd>
                  {rhythm.radius}
                  {pill ? ', pill buttons' : ''}
                </dd>
              </div>
            ) : null}
            {rhythm.density ? (
              <div>
                <dt>Density</dt>
                <dd className={styles.cap}>{rhythm.density}</dd>
              </div>
            ) : null}
          </dl>
        </section>

        <section className={styles.panel} aria-labelledby="dna-score">
          <h2 id="dna-score" className={styles.h2}>
            Taste score
          </h2>
          <p className={styles.score}>
            {row.score ?? '–'}
            <span>/100</span>
          </p>
          {row.score !== null ? (
            <p className={styles.muted}>{scoreVerdict(row.score, false)}</p>
          ) : null}
          <a href="/standard" className={styles.inline}>
            How we score
          </a>
        </section>
      </div>

      {row.image_url ? (
        <figure className={styles.shot}>
          <img
            src={row.image_url}
            alt={`The home page of ${domain} as captured by 1press`}
            width={1440}
            height={900}
            loading="lazy"
          />
          <figcaption className={styles.muted}>The home page of {domain}, as captured.</figcaption>
        </figure>
      ) : null}

      <section className={styles.next} aria-labelledby="dna-next">
        <div className={styles.nextText}>
          <h2 id="dna-next" className={styles.h2}>
            {nearest ? `Closest taste: ${nearest.label}` : 'Press it'}
          </h2>
          <p className={styles.muted}>
            {nearest
              ? `Of our tastes, ${domain} reads closest to ${nearest.label}. Press your own app in it, or pick another.`
              : 'Press your own app in a taste you like.'}
          </p>
        </div>
        <div className={styles.actions}>
          <a href={pressHref} className={styles.primary}>
            Press my app
          </a>
          <a href={xHref} className={styles.inline} target="_blank" rel="noopener noreferrer">
            Post on X
          </a>
          <a
            href={linkedinHref}
            className={styles.inline}
            target="_blank"
            rel="noopener noreferrer"
          >
            Share on LinkedIn
          </a>
          <a href={`/dna/${domain}/card?download=1`} className={styles.inline} download>
            Download card
          </a>
        </div>
      </section>
    </div>
  );
}
