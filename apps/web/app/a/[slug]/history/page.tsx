import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Tag, buttonClass } from '@1press/ui';
import { Container } from '@/components/page/Container';
import { Crumbs } from '@/components/library/Crumbs';
import { dateFmt, getAppHistory } from '@/lib/library/apps';
import s from '../../app.module.css';

export const revalidate = 3600;

/** Rendered on first request, then served statically until revalidated (section 31). */
export async function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await getAppHistory(slug);
  if (!data) return { title: 'App not found', robots: { index: false } };
  const { app, versions } = data;
  const first = versions.at(-1);
  const title = `${app.name} design history`;
  const description =
    `How the ${app.name} interface has changed: ${versions.length} ` +
    `${versions.length === 1 ? 'capture' : 'captures'}` +
    (first ? ` since ${dateFmt.format(new Date(first.capturedAt))}` : '') +
    `, with screens, colors and fonts from each one.`;
  return {
    title,
    description,
    alternates: { canonical: `/a/${app.slug}/history` },
    openGraph: { title, description, type: 'website', url: `/a/${app.slug}/history` },
    // One capture is not a history yet.
    robots: versions.length < 2 ? { index: false, follow: true } : undefined,
  };
}

export default async function AppHistoryPage({ params }: Props) {
  const { slug } = await params;
  const data = await getAppHistory(slug);
  if (!data) notFound();
  const { app, versions } = data;
  const path = `/a/${app.slug}`;

  return (
    <Container>
      <Crumbs
        items={[
          { name: 'Library', href: '/library' },
          { name: app.name, href: path },
          { name: 'History', href: `${path}/history` },
        ]}
      />
      <header className={s.head}>
        <div className={s.headText}>
          <h1 className={s.title}>{app.name} history</h1>
          <p className={s.lede}>
            Every time the Explorer captures {app.name}, it keeps the old version here. Redesigns
            show up as a change in screens, colors or fonts.
          </p>
          {app.autoCaptured && (
            <ul className={s.tags} aria-label="About this history">
              <li>
                <Tag tone="accent" title="Captured and tagged by the 1press Explorer">
                  Auto-captured
                </Tag>
              </li>
            </ul>
          )}
        </div>
        <div className={s.credit}>
          <p className={s.creditLine}>
            Design by{' '}
            <a href={app.creditUrl} rel="noopener" target="_blank">
              {app.creditName}
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
          </p>
          <div className={s.actions}>
            <Link href={path} className={buttonClass('secondary')}>
              Current screens
            </Link>
          </div>
        </div>
      </header>

      <section className={s.section} aria-labelledby="captures">
        <div className={s.sectionHead}>
          <h2 id="captures">Captures</h2>
          <p className={s.muted}>Newest first</p>
        </div>
        {versions.length === 0 ? (
          <p className={s.empty}>
            No captures yet. {app.name} is in the Explorer queue and its first capture will appear
            here.
          </p>
        ) : (
          <ol className={s.timeline}>
            {versions.map((v, i) => {
              const date = new Date(v.capturedAt);
              const isFirst = i === versions.length - 1;
              return (
                <li key={v.id} className={s.version}>
                  <div className={s.when}>
                    <time dateTime={date.toISOString()}>{dateFmt.format(date)}</time>
                    {i === 0 && (
                      <span>
                        <Tag>Current</Tag>
                      </span>
                    )}
                  </div>
                  <div className={s.versionBody}>
                    <p>
                      {v.diffSummary ??
                        (isFirst
                          ? `First capture of ${app.name}.`
                          : 'Recaptured with no visible redesign.')}
                    </p>
                    <p className={s.muted}>
                      {v.screenCount} {v.screenCount === 1 ? 'screen' : 'screens'}
                      {v.fonts.length > 0 &&
                        ` · ${[...new Set(v.fonts.map((f) => f.family))].join(', ')}`}
                    </p>
                    {v.palette.length > 0 && (
                      <ul
                        className={s.miniPalette}
                        aria-label={`Colors: ${v.palette.map((c) => c.hex).join(', ')}`}
                      >
                        {v.palette.map((c) => (
                          <li key={c.hex} style={{ background: c.hex }} title={c.hex} />
                        ))}
                      </ul>
                    )}
                  </div>
                  {v.thumb ? (
                    <Link href={`/screens/${v.thumb.id}`} className={s.versionThumb}>
                      <img
                        src={v.thumb.url}
                        alt={v.thumb.alt}
                        width={640}
                        height={400}
                        loading={i === 0 ? 'eager' : 'lazy'}
                      />
                    </Link>
                  ) : (
                    <span />
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </Container>
  );
}
