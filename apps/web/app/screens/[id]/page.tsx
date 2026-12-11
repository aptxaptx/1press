import type { Metadata } from 'next';
import { canonicalVariant, screenTitle } from '@/lib/seo/titles';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Tag, TagLink } from '@1press/ui';
import { buildVariants } from '@1press/taste';
import { Container } from '@/components/page/Container';
import { Capture } from '@/components/library/Capture';
import { CopyPrompt } from '@/components/library/CopyPrompt';
import { Grid } from '@/components/library/Grid';
import { ItemActions } from '@/components/library/ItemActions';
import { typeLabel } from '@/components/library/ScreenCard';
import { getScreen, relatedScreens } from '@/lib/library/items';
import { site } from '@/lib/site';
import s from './page.module.css';

export const revalidate = 300;

type Props = { params: Promise<{ id: string }> };

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const sc = await getScreen((await params).id);
  if (!sc) return { title: 'Screen not found' };
  const type = typeLabel(sc.screenType).toLowerCase();
  const self = { id: sc.id, viewport: sc.viewport, theme: sc.theme };
  const canonical = canonicalVariant(
    sc.variants.some((v) => v.id === sc.id) ? sc.variants : [...sc.variants, self],
    sc.id,
  );
  const typed = /\b(page|screen)$/.test(type) ? type : `${type} page`;
  return {
    title: screenTitle(sc.app.name, typed, sc.pageUrl),
    description:
      (sc.summary ?? `${sc.altText}.`) +
      ` A real ${type} from ${sc.app.name}, with its colors, elements and a prompt for your AI.`,
    alternates: { canonical: `/screens/${canonical}` },
  };
}

const variantName = (v: { viewport: number | null; theme: string }) =>
  `${v.viewport ? `${v.viewport}px` : 'Screen'} ${v.theme}`;

export default async function ScreenPage({ params }: Props) {
  const sc = await getScreen((await params).id);
  if (!sc) notFound();
  const related = await relatedScreens({
    id: sc.id,
    screenType: sc.screenType,
    appSlug: sc.app.slug,
    theme: sc.theme,
  });
  const type = typeLabel(sc.screenType);
  const path = `/screens/${sc.id}`;
  const variants = buildVariants({
    slug: sc.pattern?.slug ?? '',
    title: sc.title,
    appName: sc.app.name,
    screenType: sc.screenType ?? 'screen',
    tokens: {
      colors: Object.fromEntries(sc.colors.slice(0, 6).map((c, i) => [`color-${i + 1}`, c])),
      fonts: { heading: 'system-ui, sans-serif', body: 'system-ui, sans-serif' },
      typeScale: [],
      spacing: [],
      radius: [],
    },
    why: [],
    structure: sc.uiElements
      .slice(0, 8)
      .map((e) => e.name.charAt(0).toUpperCase() + e.name.slice(1)),
  });
  // Screens without a pattern link back to the screen itself.
  const screenVariants = Object.fromEntries(
    Object.entries(variants).map(([k, v]) => [
      k,
      v.replace(/https:\/\/1press\.com\/p\/\S*/, `https://1press.com${path}`),
    ]),
  ) as typeof variants;
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'ImageObject',
      contentUrl: `${site.url}${sc.imageUrl}`,
      caption: sc.altText,
      width: sc.width,
      height: sc.height,
      creditText: sc.app.creditName,
      dateCreated: sc.capturedAt,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Library', item: `${site.url}/library` },
        {
          '@type': 'ListItem',
          position: 2,
          name: sc.app.name,
          item: `${site.url}/a/${sc.app.slug}`,
        },
        { '@type': 'ListItem', position: 3, name: sc.title, item: `${site.url}${path}` },
      ],
    },
  ];

  return (
    <Container>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <nav aria-label="Breadcrumb" className={s.crumbs}>
        <Link href="/library">Library</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/a/${sc.app.slug}`}>{sc.app.name}</Link>
      </nav>

      <div className={s.layout}>
        <div className={s.media}>
          {sc.variants.length > 1 && (
            <nav aria-label="Sizes and themes" className={s.variants}>
              {sc.variants.map((v) => (
                <Link
                  key={v.id}
                  href={`/screens/${v.id}`}
                  aria-current={v.id === sc.id ? 'page' : undefined}
                  className={s.variant}
                >
                  {variantName(v)}
                </Link>
              ))}
            </nav>
          )}
          <Capture
            src={sc.displayUrl}
            alt={sc.altText}
            width={sc.width}
            height={sc.height}
            blur={sc.blur}
          />
        </div>

        <aside className={s.aside}>
          <div className={s.labels}>
            <TagLink href={sc.screenType ? `/examples/${sc.screenType}` : '/library'} tone="accent">
              {type}
            </TagLink>
            {sc.autoCaptured && <Tag>Auto-captured</Tag>}
          </div>
          <h1 className={s.title}>{sc.title}</h1>
          {sc.summary && <p className={s.summary}>{sc.summary}</p>}
          <p className={s.credit}>
            From{' '}
            <Link href={`/a/${sc.app.slug}`} className={s.app}>
              {sc.app.name}
            </Link>
            {' · '}
            <a href={sc.app.creditUrl} rel="noopener" target="_blank">
              {new URL(sc.app.creditUrl).hostname.replace(/^www\./, '')}
            </a>
          </p>
          {sc.pattern && (
            <p className={s.pattern}>
              Curated as a pattern with why it works and exact tokens:{' '}
              <Link href={`/p/${sc.pattern.slug}`}>{sc.pattern.title}</Link>
            </p>
          )}
          <CopyPrompt
            itemId={sc.id}
            itemType="screen"
            variants={screenVariants}
            initialPulls={sc.pulls}
          />
          <ItemActions
            itemType="screen"
            itemId={sc.id}
            path={path}
            reportHref={`/takedown?url=${encodeURIComponent(path)}`}
          />

          <dl className={s.facts}>
            <div>
              <dt>Platform</dt>
              <dd>
                <Link href={`/library?platform=${sc.platform}`}>
                  {sc.platform === 'web' ? 'Web' : sc.platform === 'ios' ? 'iOS' : 'Android'}
                </Link>
                {sc.viewport ? ` · ${sc.viewport}px` : ''}
              </dd>
            </div>
            <div>
              <dt>Theme</dt>
              <dd>
                <Link href={`/library?theme=${sc.theme}`}>
                  {sc.theme === 'dark' ? 'Dark' : 'Light'}
                </Link>
              </dd>
            </div>
            {sc.tasteScore != null && (
              <div>
                <dt>Taste score</dt>
                <dd>
                  {sc.tasteScore} <Link href="/standard">of 100</Link>
                </dd>
              </div>
            )}
            <div>
              <dt>Captured</dt>
              <dd>
                <time dateTime={sc.capturedAt}>
                  {new Date(sc.capturedAt).toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </time>
              </dd>
            </div>
          </dl>

          {sc.colors.length > 0 && (
            <div className={s.block}>
              <h2 className={s.h}>Colors</h2>
              <ul className={s.colors}>
                {sc.colors.slice(0, 8).map((c) => (
                  <li key={c}>
                    <Link
                      href={`/library?color=${c.replace('#', '')}`}
                      className={s.color}
                      aria-label={`Screens with ${c}`}
                    >
                      <span style={{ background: c }} aria-hidden="true" />
                      <code>{c}</code>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {sc.uiElements.length > 0 && (
            <div className={s.block}>
              <h2 className={s.h}>Elements</h2>
              <ul className={s.tags}>
                {sc.uiElements.map((e) => (
                  <li key={e.slug}>
                    <TagLink href={`/ui-elements/${e.slug}`}>{e.name}</TagLink>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {sc.styles.length > 0 && (
            <div className={s.block}>
              <h2 className={s.h}>Style</h2>
              <ul className={s.tags}>
                {sc.styles.map((e) => (
                  <li key={e.slug}>
                    <TagLink href={`/library?style=${e.slug}`}>{e.name}</TagLink>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {sc.flows.length > 0 && (
            <div className={s.block}>
              <h2 className={s.h}>In flows</h2>
              <ul className={s.list}>
                {sc.flows.map((f) => (
                  <li key={f.slug}>
                    <Link href={`/flows/${f.slug}`}>{f.name}</Link>{' '}
                    <span className={s.muted}>step {f.step}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      {sc.ocrText.trim() && (
        <details className={s.ocr}>
          <summary>Text on this screen</summary>
          <p>{sc.ocrText.slice(0, 4000)}</p>
        </details>
      )}

      {related.length > 0 && (
        <section className={s.related} aria-labelledby="related">
          <h2 id="related" className={s.h2}>
            More like this
          </h2>
          <Grid items={related} />
        </section>
      )}
    </Container>
  );
}
