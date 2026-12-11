import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Tag, buttonClass } from '@1press/ui';
import { Container } from '@/components/page/Container';
import { Crumbs, JsonLd, absoluteUrl } from '@/components/library/Crumbs';
import { typeLabel } from '@/components/library/ScreenCard';
import { getFlowPage, hostOf } from '@/lib/library/apps';
import s from '../../a/app.module.css';

export const revalidate = 3600;

/** Rendered on first request, then served statically until revalidated (section 31). */
export async function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const flow = await getFlowPage(slug);
  if (!flow) return { title: 'Flow not found', robots: { index: false } };
  const steps = flow.steps.map((st) => typeLabel(st.screenType).toLowerCase()).join(' to ');
  const title = `${flow.app.name} ${flow.flowTypeName.toLowerCase()} flow: ${flow.name}`;
  const description =
    `The ${flow.name.toLowerCase()} flow in ${flow.app.name}, step by step` +
    (steps ? ` (${steps})` : '') +
    `, with a note on what each screen does. Captured from the live app.`;
  return {
    title,
    description,
    alternates: { canonical: `/flows/${flow.slug}` },
    openGraph: { title, description, type: 'website', url: `/flows/${flow.slug}` },
  };
}

export default async function FlowPage({ params }: Props) {
  const { slug } = await params;
  const flow = await getFlowPage(slug);
  if (!flow) notFound();
  const appPath = `/a/${flow.app.slug}`;
  const path = `/flows/${flow.slug}`;

  return (
    <Container wide>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'CreativeWork',
          name: `${flow.app.name}: ${flow.name}`,
          url: absoluteUrl(path),
          genre: `${flow.flowTypeName} flow`,
          creator: { '@type': 'Organization', name: flow.app.creditName, url: flow.app.creditUrl },
          hasPart: flow.steps.map((st) => ({
            '@type': 'ImageObject',
            position: st.index,
            contentUrl: absoluteUrl(st.thumbUrl),
            caption: st.note ?? st.alt,
          })),
        }}
      />
      <Crumbs
        items={[
          { name: 'Library', href: '/library' },
          { name: flow.app.name, href: appPath },
          { name: flow.name, href: path },
        ]}
      />
      <header className={s.head}>
        <div className={s.headText}>
          <h1 className={s.title}>{flow.name}</h1>
          <p className={s.lede}>
            A {flow.flowTypeName.toLowerCase()} flow in <Link href={appPath}>{flow.app.name}</Link>,
            in {flow.steps.length} {flow.steps.length === 1 ? 'step' : 'steps'}.
          </p>
          <ul className={s.tags} aria-label="About this flow">
            <li>
              <Tag>{flow.flowTypeName}</Tag>
            </li>
            {flow.autoCaptured && (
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
            <a href={flow.app.creditUrl} rel="noopener" target="_blank">
              {flow.app.creditName}
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
          </p>
          <div className={s.actions}>
            <a
              href={flow.app.creditUrl}
              rel="noopener"
              target="_blank"
              className={buttonClass('secondary')}
            >
              Visit {hostOf(flow.app.creditUrl)}
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
          </div>
        </div>
      </header>

      <section className={s.section} aria-labelledby="steps">
        <div className={s.sectionHead}>
          <h2 id="steps">Steps</h2>
          <p className={s.muted}>Open a step to see the full screen</p>
        </div>
        {flow.steps.length === 0 ? (
          <p className={s.empty}>The screens in this flow are not public yet.</p>
        ) : (
          <ol className={s.strip}>
            {flow.steps.map((st) => (
              <li key={st.screenId} className={s.step}>
                <div className={s.stepHead} aria-hidden="true">
                  <span className={s.stepNum}>{st.index}</span>
                  <span className={s.stepRule} />
                </div>
                <Link href={`/screens/${st.screenId}`} className={s.stepLink}>
                  <span
                    className={s.stepFrame}
                    style={st.blur ? { backgroundImage: `url(${st.blur})` } : undefined}
                  >
                    <img
                      src={st.thumbUrl}
                      alt={st.alt}
                      width={640}
                      height={400}
                      loading={st.index <= 3 ? 'eager' : 'lazy'}
                    />
                  </span>
                  <span className={s.cardTitle}>
                    <span className="visually-hidden">Step {st.index}: </span>
                    {st.title}
                  </span>
                </Link>
                {st.note && <p className={s.note}>{st.note}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>

      {flow.others.length > 0 && (
        <section className={s.section} aria-labelledby="more">
          <div className={s.sectionHead}>
            <h2 id="more">More flows from {flow.app.name}</h2>
          </div>
          <ul className={s.related}>
            {flow.others.map((o) => (
              <li key={o.slug}>
                <Link href={`/flows/${o.slug}`}>{o.name}</Link>
              </li>
            ))}
            <li>
              <Link href={appPath}>All of {flow.app.name}</Link>
            </li>
          </ul>
        </section>
      )}
    </Container>
  );
}
