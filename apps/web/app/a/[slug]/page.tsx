import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Tag, TagLink, buttonClass } from '@1press/ui';
import { Container } from '@/components/page/Container';
import { Grid } from '@/components/library/Grid';
import { Crumbs, JsonLd, absoluteUrl } from '@/components/library/Crumbs';
import {
  dateFmt,
  getAppPage,
  hostOf,
  platformLabel,
  type AppInfo,
  type SystemSummary,
} from '@/lib/library/apps';
import s from '../app.module.css';

type Props = { params: Promise<{ slug: string }> };

export const revalidate = 3600;

/** Rendered on first request, then served statically until revalidated (section 31). */
export async function generateStaticParams() {
  return [];
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function describe(app: AppInfo, flows: number): string {
  const what = app.categoryName ? `${app.categoryName.toLowerCase()} app` : 'app';
  return (
    `${app.name} UI: ${plural(app.pageCount, 'page')} and ${plural(flows, 'flow')} captured from ` +
    `the live ${what}, with its colors, fonts and type scale. Credited to ${app.creditName}.`
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await getAppPage(slug);
  if (!data) return { title: 'App not found', robots: { index: false } };
  const { app } = data;
  const title = `${app.name} UI and design system`;
  const description = describe(app, data.flows.length);
  return {
    title,
    description,
    alternates: { canonical: `/a/${app.slug}` },
    openGraph: { title, description, type: 'website', url: `/a/${app.slug}` },
    // Thin pages stay out of the index until the Explorer fills them in.
    robots: app.pageCount < 6 && data.flows.length === 0 ? { index: false } : undefined,
  };
}

export default async function AppPage({ params }: Props) {
  const { slug } = await params;
  const data = await getAppPage(slug);
  if (!data) notFound();
  const { app, screens, flows, patterns, system } = data;
  const path = `/a/${app.slug}`;

  return (
    <Container wide>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'SoftwareApplication',
          name: app.name,
          url: app.url,
          description: app.description ?? describe(app, flows.length),
          applicationCategory: app.categoryName ?? undefined,
          operatingSystem: app.platforms.map(platformLabel).join(', '),
          author: { '@type': 'Organization', name: app.creditName, url: app.creditUrl },
          screenshot: screens.slice(0, 6).map((c) => ({
            '@type': 'ImageObject',
            contentUrl: absoluteUrl(c.thumbUrl),
            caption: c.altText,
          })),
          mainEntityOfPage: absoluteUrl(path),
        }}
      />
      <Crumbs
        items={[
          { name: 'Library', href: '/library' },
          { name: app.name, href: path },
        ]}
      />

      <header className={s.head}>
        <div className={s.headText}>
          <h1 className={s.title}>{app.name}</h1>
          <p className={s.lede}>
            {app.description ??
              `${plural(app.pageCount, 'page')} of ${app.name}, captured from the live product.`}
          </p>
          <ul className={s.tags} aria-label="About this app">
            {app.category && (
              <li>
                <TagLink href={`/library?category=${app.category}`}>
                  {app.categoryName ?? app.category}
                </TagLink>
              </li>
            )}
            {app.platforms.map((p) => (
              <li key={p}>
                <Tag>{platformLabel(p)}</Tag>
              </li>
            ))}
            {app.autoCaptured && (
              <li>
                <Tag tone="accent" title="Captured and tagged by the 1press Explorer">
                  Auto-captured
                </Tag>
              </li>
            )}
          </ul>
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
            <a
              href={app.creditUrl}
              rel="noopener"
              target="_blank"
              className={buttonClass('secondary')}
            >
              Visit {hostOf(app.creditUrl)}
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
            <Link href={`${path}/history`} className={buttonClass('ghost')}>
              Capture history
            </Link>
          </div>
          {app.lastCaptured && (
            <p className={s.muted}>Last captured {dateFmt.format(new Date(app.lastCaptured))}</p>
          )}
        </div>
      </header>

      <section className={s.section} aria-labelledby="screens">
        <div className={s.sectionHead}>
          <h2 id="screens">Screens</h2>
          {app.screenCount > 0 && (
            <p className={s.muted}>
              {plural(app.screenCount, 'capture')} across {plural(app.pageCount, 'page')}
            </p>
          )}
        </div>
        {screens.length > 0 ? (
          <Grid items={screens} />
        ) : (
          <p className={s.empty}>No screens yet. The Explorer has this app in its queue.</p>
        )}
      </section>

      {flows.length > 0 && (
        <section className={s.section} aria-labelledby="flows">
          <div className={s.sectionHead}>
            <h2 id="flows">Flows</h2>
            <p className={s.muted}>Pages in the order a visitor moves through them</p>
          </div>
          <ul className={s.cards}>
            {flows.map((f) => (
              <li key={f.slug}>
                <Link href={`/flows/${f.slug}`} className={s.flowCard}>
                  <span className={s.flowThumbs} aria-hidden="true">
                    {f.thumbs.map((t, i) => (
                      <img key={i} src={t.url} alt="" width={640} height={400} loading="lazy" />
                    ))}
                  </span>
                  <span className={s.cardTitle}>{f.name}</span>
                  <span className={s.cardMeta}>
                    {f.flowTypeName} · {plural(f.steps, 'step')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {patterns.length > 0 && (
        <section className={s.section} aria-labelledby="patterns">
          <div className={s.sectionHead}>
            <h2 id="patterns">Patterns</h2>
            <p className={s.muted}>Curated screens with notes on why they work</p>
          </div>
          <ul className={s.cards}>
            {patterns.map((p) => (
              <li key={p.slug}>
                <Link href={`/p/${p.slug}`} className={s.patternCard}>
                  <span className={s.patternFrame}>
                    <img src={p.thumbUrl} alt={p.alt} width={640} height={400} loading="lazy" />
                  </span>
                  <span className={s.cardTitle}>{p.title}</span>
                  {p.summary && <span className={s.cardMeta}>{p.summary}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {system && <SystemBlock system={system} app={app} />}
    </Container>
  );
}

const ROLE_NAMES: Record<string, string> = {
  background: 'Background',
  surface: 'Surface',
  text: 'Text',
  muted: 'Muted',
  accent: 'Accent',
  border: 'Border',
  heading: 'Headings',
  body: 'Body',
  mono: 'Code',
};
const roleName = (r: string) => ROLE_NAMES[r] ?? (r === 'other' ? 'Other' : r);

function SystemBlock({ system, app }: { system: SystemSummary; app: AppInfo }) {
  const rows: { label: string; values: number[]; unit: string }[] = [
    { label: 'Weights', values: system.weights, unit: '' },
    { label: 'Radius', values: system.radius, unit: 'px' },
    { label: 'Spacing', values: system.spacing, unit: 'px' },
  ].filter((r) => r.values.length > 0);
  return (
    <section className={s.section} aria-labelledby="system">
      <div className={s.sectionHead}>
        <h2 id="system">Design system</h2>
        <p className={s.muted}>
          Read from the live CSS on {dateFmt.format(new Date(system.capturedAt))}. Exact values,
          shown for study.
        </p>
      </div>
      <div className={s.system}>
        {system.palette.length > 0 && (
          <div className={s.block}>
            <h3 className={s.blockTitle}>Palette</h3>
            <ul className={s.swatches}>
              {system.palette.map((c) => (
                <li key={c.hex} className={s.swatch}>
                  <span className={s.chip} style={{ background: c.hex }} aria-hidden="true" />
                  <span className={s.swatchRole}>{roleName(c.role)}</span>
                  <code className={s.code}>{c.hex}</code>
                </li>
              ))}
            </ul>
          </div>
        )}
        {system.fonts.length > 0 && (
          <div className={s.block}>
            <h3 className={s.blockTitle}>Type</h3>
            <dl className={s.defs}>
              {system.fonts.map((f) => (
                <div key={f.role}>
                  <dt>{roleName(f.role)}</dt>
                  <dd>{f.family}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        {system.typeScale.length > 0 && (
          <div className={`${s.block} ${s.blockWide}`}>
            <h3 className={s.blockTitle}>Type scale</h3>
            <ol className={s.scale}>
              {system.typeScale.map((size) => (
                <li key={size}>
                  <span
                    className={s.scaleSample}
                    style={{ fontSize: `${Math.min(size, 64)}px` }}
                    aria-hidden="true"
                  >
                    Aa
                  </span>
                  <span className={s.code}>{size}px</span>
                </li>
              ))}
            </ol>
          </div>
        )}
        {rows.length > 0 && (
          <div className={`${s.block} ${s.blockWide}`}>
            <dl className={s.defs}>
              {rows.map((r) => (
                <div key={r.label}>
                  <dt>{r.label}</dt>
                  <dd className={s.code}>{r.values.map((v) => `${v}${r.unit}`).join('  ')}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
      <p className={s.footnote}>
        Credited to{' '}
        <a href={app.creditUrl} rel="noopener">
          {app.creditName}
        </a>
        .{' '}
        {system.systemSlug ? (
          <Link href={`/s/${system.systemSlug}`}>Open the full {app.name}-inspired system</Link>
        ) : (
          'A curated system in this spirit is on the way.'
        )}
      </p>
    </section>
  );
}
