import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CodeBlock, Tabs, Tag } from '@1press/ui';
import { tokensToCss, tokensToJson } from '@1press/taste';
import { principleHref } from '@1press/tools/learn/principles';
import { GlossaryText } from '@/components/GlossaryText';
import { Container } from '@/components/page/Container';
import { Capture } from '@/components/library/Capture';
import { CopyPrompt } from '@/components/library/CopyPrompt';
import { ItemActions } from '@/components/library/ItemActions';
import { Tokens } from '@/components/library/Tokens';
import { typeLabel } from '@/components/library/ScreenCard';
import { getPattern, relatedPatterns } from '@/lib/library/items';
import { site } from '@/lib/site';
import s from './page.module.css';

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getPattern((await params).slug);
  if (!p) return { title: 'Pattern not found' };
  const description = `${p.summary ?? p.title} A ${typeLabel(p.screenType).toLowerCase()} pattern from ${p.app.name}, with why it works, tokens and a prompt for your AI.`;
  return {
    title: `${p.title}: ${p.app.name} ${typeLabel(p.screenType).toLowerCase()} pattern`,
    description: description.slice(0, 300),
    alternates: { canonical: `/p/${p.slug}` },
  };
}

const RUBRIC_ORDER = [
  'hierarchy',
  'composition',
  'typography',
  'color',
  'copy',
  'craft',
  'originality',
];

function principleName(slug: string): string {
  const s = slug.replace(/-/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default async function PatternPage({ params }: Props) {
  const p = await getPattern((await params).slug);
  if (!p) notFound();
  const related = await relatedPatterns({
    id: p.id,
    screenType: p.screenType,
    appSlug: p.app.slug,
  });
  const credit = {
    slug: p.slug,
    title: p.title,
    appName: p.app.name,
    creator: p.creator?.handle ?? null,
  };
  const path = `/p/${p.slug}`;
  // Each glossary term is linked once on the page (section 17).
  const glossaryLinked = new Set<string>();
  const type = typeLabel(p.screenType);
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'CreativeWork',
      name: p.title,
      description: p.summary ?? undefined,
      url: `${site.url}${path}`,
      image: {
        '@type': 'ImageObject',
        contentUrl: `${site.url}${p.displayUrl}`,
        caption: p.altText,
      },
      creator: p.creator
        ? {
            '@type': 'Person',
            name: p.creator.name ?? p.creator.handle,
            url: `${site.url}/@${p.creator.handle}`,
          }
        : { '@type': 'Organization', name: p.app.creditName, url: p.app.creditUrl },
      dateModified: p.updatedAt,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Library', item: `${site.url}/library` },
        {
          '@type': 'ListItem',
          position: 2,
          name: type,
          item: p.screenType ? `${site.url}/examples/${p.screenType}` : `${site.url}/library`,
        },
        { '@type': 'ListItem', position: 3, name: p.title, item: `${site.url}${path}` },
      ],
    },
  ];
  const rubric = RUBRIC_ORDER.filter((k) => typeof p.rubric[k] === 'number');
  const mcp = `get_pattern("${p.slug}")`;

  return (
    <Container>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <nav aria-label="Breadcrumb" className={s.crumbs}>
        <Link href="/library">Library</Link>
        <span aria-hidden="true">/</span>
        <Link href={p.screenType ? `/examples/${p.screenType}` : '/library'}>{type}</Link>
      </nav>

      <div className={s.layout}>
        <div className={s.media}>
          <Capture
            src={p.displayUrl}
            alt={p.altText}
            width={p.width}
            height={p.height}
            blur={p.blur}
            pins={p.callouts}
          />
        </div>

        <aside className={s.aside}>
          <div className={s.labels}>
            <Tag tone="accent">Pattern</Tag>
            {p.featuredAt && <Tag>Featured</Tag>}
            {p.autoCaptured && <Tag>Auto-captured</Tag>}
          </div>
          <h1 className={s.title}>{p.title}</h1>
          {p.summary && <p className={s.summary}>{p.summary}</p>}
          <p className={s.credit}>
            From{' '}
            <Link href={`/a/${p.app.slug}`} className={s.app}>
              {p.app.name}
            </Link>
            {p.creator && (
              <>
                {' '}
                by <Link href={`/@${p.creator.handle}`}>@{p.creator.handle}</Link>
              </>
            )}
            {' · '}
            <a href={p.app.creditUrl} rel="noopener" target="_blank">
              {new URL(p.app.creditUrl).hostname.replace(/^www\./, '')}
            </a>
          </p>
          <CopyPrompt itemId={p.id} variants={p.variants} initialPulls={p.pulls} />
          <ItemActions
            itemType="pattern"
            itemId={p.id}
            path={path}
            reportHref={`/takedown?url=${encodeURIComponent(path)}`}
          />
          <Link href={`${path}/comments`} className={s.comments}>
            Comments and discussion
          </Link>
        </aside>
      </div>

      <section className={s.section} aria-labelledby="why">
        <h2 id="why" className={s.h2}>
          Why it works
        </h2>
        <ol className={s.why}>
          {p.why.map((w, i) => (
            <li key={i} className={s.point}>
              <h3 className={s.pointTitle}>{w.title}</h3>
              <p>
                <GlossaryText text={w.body} linked={glossaryLinked} />
              </p>
              {w.principle && (
                <Link href={principleHref(w.principle)} className={s.learn}>
                  Learn: {principleName(w.principle)}
                </Link>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section className={s.section} aria-labelledby="tokens">
        <h2 id="tokens" className={s.h2}>
          Tokens
        </h2>
        <p className={s.note}>
          Measured from the live page, shown for study. Each export keeps the credit line.
        </p>
        <Tokens tokens={p.tokens} />
        <div className={s.exports}>
          <Tabs
            label="Token formats"
            tabs={[
              {
                value: 'css',
                label: 'CSS variables',
                content: (
                  <CodeBlock
                    code={tokensToCss(p.tokens, credit)}
                    language="css"
                    label="tokens.css"
                  />
                ),
              },
              {
                value: 'json',
                label: 'JSON',
                content: (
                  <CodeBlock
                    code={tokensToJson(p.tokens, credit)}
                    language="json"
                    label="tokens.json"
                  />
                ),
              },
            ]}
          />
        </div>
      </section>

      <section className={s.section} aria-labelledby="mcp">
        <h2 id="mcp" className={s.h2}>
          Use it from your AI
        </h2>
        <p className={s.note}>
          With the 1press MCP installed, your AI fetches this pattern itself.{' '}
          <Link href="/docs/mcp">Set up the MCP</Link>.
        </p>
        <div className={s.mcp}>
          <CodeBlock code={mcp} label="MCP tool call" />
          <CodeBlock
            code={`claude mcp add --transport http 1press https://mcp.1press.com/mcp`}
            label="Claude Code"
          />
        </div>
      </section>

      {rubric.length > 0 && (
        <section className={s.section} aria-labelledby="rubric">
          <h2 id="rubric" className={s.h2}>
            Curator scores
          </h2>
          <p className={s.note}>
            Scored 1 to 5 against the <Link href="/standard">taste standard</Link>
            {p.rubricAvg ? `; average ${p.rubricAvg.toFixed(1)}.` : '.'}
          </p>
          <dl className={s.rubric}>
            {rubric.map((k) => (
              <div key={k} className={s.score}>
                <dt>{k.charAt(0).toUpperCase() + k.slice(1)}</dt>
                <dd>
                  <span
                    className={s.bar}
                    style={{ ['--v' as string]: p.rubric[k]! / 5 }}
                    aria-hidden="true"
                  />
                  {p.rubric[k]}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {related.length > 0 && (
        <section className={s.section} aria-labelledby="related">
          <h2 id="related" className={s.h2}>
            Related patterns
          </h2>
          <ul className={s.related}>
            {related.map((r) => (
              <li key={r.slug}>
                <Link href={`/p/${r.slug}`} className={s.relatedLink}>
                  <img
                    src={r.thumbUrl}
                    alt={`${r.appName}: ${r.title}`}
                    width={640}
                    height={400}
                    loading="lazy"
                    className={s.relatedImg}
                  />
                  <span className={s.relatedTitle}>{r.title}</span>
                  <span className={s.relatedMeta}>{r.appName}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Container>
  );
}
