import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CodeBlock } from '@1press/ui';
import { previewVars } from '@1press/community/preview';
import { profileHref } from '@1press/community';
import { PreviewFrame } from '@/components/community/systems/PreviewFrame';
import { TokenTables } from '@/components/community/systems/TokenTables';
import k from '@/components/community/kit.module.css';
import { asViewer } from '@/lib/community/db';
import { FONT_ALIASES } from '@/lib/community/fontAliases';
import { currentUser, isCurator } from '@/lib/community/session';
import {
  creditLabel,
  currentVersion,
  forksOf,
  systemBySlug,
  versionHistory,
  type SystemRow,
} from '@/lib/community/systems';
import { forkSystem, submitForPublicReview } from '@/lib/community/actions/systems';
import { PullButton, PullCount, PullProvider, PullStatus } from './Pull';
import s from './system.module.css';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const SOURCE_LABEL: Record<SystemRow['source'], string> = {
  explorer: 'From a real app',
  creator: 'By a creator',
  brand: 'Brand builder',
  fork: 'Fork',
  tool: 'Made with tools',
};

const dateFmt = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const viewer = await currentUser();
  const row = await asViewer(viewer, (sql) => systemBySlug(sql, slug));
  if (!row) return { title: 'Design system not found', robots: { index: false } };
  const credit = creditLabel(row);
  const title = `${row.name} design system: colors, type and tokens`;
  const description = (
    `${row.description ? `${row.description} ` : ''}${credit.label}. Live components, light and dark tokens, ` +
    `a master prompt and exports for CSS, Tailwind, shadcn and CLAUDE.md.`
  ).slice(0, 300);
  const indexable = row.visibility === 'public' && row.status === 'published';
  return {
    title,
    description,
    alternates: { canonical: `/s/${row.slug}` },
    openGraph: { title, description, type: 'website', url: `/s/${row.slug}` },
    ...(indexable ? {} : { robots: { index: false, follow: false } }),
  };
}

export default async function SystemPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const viewer = await currentUser();
  const data = await asViewer(viewer, async (sql) => {
    const row = await systemBySlug(sql, slug);
    if (!row) return null;
    const [version, history, forks, mine] = await Promise.all([
      currentVersion(sql, row),
      versionHistory(sql, row.id),
      forksOf(sql, row.id),
      viewer
        ? sql<{ slug: string; name: string }[]>`
            select slug, name from systems where forked_from = ${row.id} and owner_id = ${viewer.id}
            order by created_at desc limit 10`
        : Promise.resolve([] as { slug: string; name: string }[]),
    ]);
    return { row, version, history, forks, mine };
  });
  if (!data) notFound();
  const { row, version, history, forks, mine } = data;
  const credit = creditLabel(row);
  const isOwner = Boolean(viewer && row.ownerId === viewer.id);
  const canEdit = isOwner || isCurator(viewer);
  const back = `/s/${row.slug}`;
  const publicForks = forks.filter((f) => !mine.some((m) => m.slug === f.slug));

  const header = (
    <header className={s.head}>
      <nav aria-label="Breadcrumb" className={s.crumbs}>
        <Link href="/systems">Systems</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{row.name}</span>
      </nav>
      <div className={s.titleRow}>
        <h1 className={k.title}>{row.name}</h1>
        <ul className={s.pills} aria-label="About this system">
          <li className={k.pillMuted}>{SOURCE_LABEL[row.source]}</li>
          {version ? <li className={k.pill}>Version {version.version}</li> : null}
          {row.visibility !== 'public' ? <li className={k.pillMuted}>{row.visibility}</li> : null}
          {row.status !== 'published' ? <li className={k.pillMuted}>{row.status}</li> : null}
        </ul>
      </div>
      {row.description ? <p className={k.lede}>{row.description}</p> : null}
      <p className={s.credit}>
        {credit.href ? <Link href={credit.href}>{credit.label}</Link> : credit.label}
        {row.original ? (
          <>
            {' · '}
            <span data-testid="forked-from">
              Forked from <Link href={`/s/${row.original.slug}`}>{row.original.name}</Link>
              {row.original.creatorName ? ` by ${row.original.creatorName}` : ''}
            </span>
          </>
        ) : null}
        {row.source === 'explorer' ? ' · Inspired by, not affiliated' : ''}
      </p>
    </header>
  );

  if (!version) {
    return (
      <div className={k.page}>
        {header}
        <div className={k.empty}>
          <p style={{ color: 'var(--ink)', fontWeight: 600 }}>No published version yet</p>
          <p>Publish a first version from the editor to preview and pull this system.</p>
          {canEdit ? (
            <Link className={k.button} href={`/studio/systems/edit/${row.id}`}>
              Open the editor
            </Link>
          ) : null}
        </div>
      </div>
    );
  }

  const light = previewVars(version.tokens, 'light', FONT_ALIASES);
  const dark = previewVars(version.tokens, 'dark', FONT_ALIASES);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: `${row.name} design system`,
    url: `https://1press.com/s/${row.slug}`,
    version: String(version.version),
    ...(row.description ? { description: row.description } : {}),
    ...(row.creator?.handle
      ? {
          creator: {
            '@type': 'Person',
            name: row.creator.name,
            url: `https://1press.com${profileHref(row.creator.handle)}`,
          },
        }
      : {}),
    ...(row.original ? { isBasedOn: `https://1press.com/s/${row.original.slug}` } : {}),
  };

  return (
    <PullProvider
      systemId={row.id}
      versionId={version.id}
      prompt={version.prompt}
      initial={row.pulls}
    >
      <div className={k.page}>
        {row.visibility === 'public' && row.status === 'published' ? (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
          />
        ) : null}
        {header}

        <div className={s.actionBar}>
          <div className={s.actions}>
            <PullButton />
            <Link className={k.buttonSecondary} href={`/s/${row.slug}/export`}>
              Export
            </Link>
            {canEdit ? (
              <Link className={k.buttonSecondary} href={`/studio/systems/edit/${row.id}`}>
                Edit
              </Link>
            ) : null}
            {viewer && !isOwner ? (
              <form action={forkSystem}>
                <input type="hidden" name="systemId" value={row.id} />
                <input type="hidden" name="back" value={back} />
                <button type="submit" className={k.buttonSecondary}>
                  Fork
                </button>
              </form>
            ) : null}
            {!viewer ? (
              <Link className={k.buttonGhost} href={`/signin?next=${encodeURIComponent(back)}`}>
                Sign in to fork
              </Link>
            ) : null}
          </div>
          <dl className={s.stats}>
            <div>
              <dt className={k.statLabel}>Pulls</dt>
              <dd className={k.statValue}>
                <PullCount />
              </dd>
            </div>
            <div>
              <dt className={k.statLabel}>This week</dt>
              <dd className={k.statValue}>{row.pulls7d.toLocaleString('en-US')}</dd>
            </div>
          </dl>
        </div>
        <PullStatus />

        {sp.forked ? (
          <div className={`${k.notice} ${s.notice}`} role="status">
            <p>
              This is your fork, credited to {row.original?.name ?? 'the original'}. It is private
              until you send it to curators. Change it in the editor.
            </p>
          </div>
        ) : null}
        {sp.submitted ? (
          <div className={`${k.notice} ${s.notice}`} role="status">
            <p>Sent to curators. It goes public once they approve it.</p>
          </div>
        ) : null}
        {isOwner && row.visibility === 'private' ? (
          <form action={submitForPublicReview} className={s.ownerBar}>
            <input type="hidden" name="systemId" value={row.id} />
            <p className={k.muted}>Only you can see this system.</p>
            <button type="submit" className={k.buttonSecondary}>
              Submit for public review
            </button>
          </form>
        ) : null}

        <section className={k.section} aria-labelledby="preview">
          <h2 id="preview" className={k.h2}>
            Components
          </h2>
          <PreviewFrame name={row.name} light={light} dark={dark} />
        </section>

        <section className={k.section} aria-labelledby="tokens">
          <h2 id="tokens" className={k.h2}>
            Tokens
          </h2>
          <TokenTables tokens={version.tokens} />
        </section>

        <div className={s.columns}>
          <section className={k.section} aria-labelledby="rules">
            <h2 id="rules" className={k.h2}>
              Usage rules
            </h2>
            {version.rules.length ? (
              <ol className={s.rules}>
                {version.rules.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ol>
            ) : (
              <p className={k.muted}>No rules yet.</p>
            )}
          </section>
          <section className={k.section} aria-labelledby="components-list">
            <h2 id="components-list" className={k.h2}>
              Component notes
            </h2>
            <dl className={s.components}>
              {version.components.map((c) => (
                <div key={c.name}>
                  <dt>
                    {c.name}
                    {c.variants?.length ? (
                      <span className={k.muted}> · {c.variants.join(', ')}</span>
                    ) : null}
                  </dt>
                  <dd>{c.description}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <section className={k.section} aria-labelledby="prompt">
          <div className={s.sectionHead}>
            <h2 id="prompt" className={k.h2}>
              Master prompt
            </h2>
            <PullButton label="Copy prompt" quiet />
          </div>
          <pre className={s.prompt} tabIndex={0}>
            {version.prompt}
          </pre>
        </section>

        <section className={k.section} aria-labelledby="mcp">
          <h2 id="mcp" className={k.h2}>
            Use it from your AI tool
          </h2>
          <p className={`${k.muted} ${s.gapBelow}`}>
            With the 1press MCP installed, ask for this system by its id. Every call is credited.
          </p>
          <CodeBlock
            label="MCP"
            code={`get_system("${row.slug}")\nget_system("${row.slug}", "css")`}
          />
        </section>

        <div className={s.columns}>
          <section className={k.section} aria-labelledby="versions">
            <h2 id="versions" className={k.h2}>
              Versions
            </h2>
            <ol className={s.versions}>
              {history.map((v) => (
                <li key={v.id}>
                  <span>Version {v.version}</span>
                  <span className={k.muted}>{dateFmt.format(v.createdAt)}</span>
                  {v.id === version.id ? <span className={k.pill}>Current</span> : null}
                </li>
              ))}
            </ol>
          </section>
          <section className={k.section} aria-labelledby="forks">
            <h2 id="forks" className={k.h2}>
              Forks
            </h2>
            {mine.length ? (
              <ul className={s.forks} data-testid="my-forks">
                {mine.map((f) => (
                  <li key={f.slug}>
                    <Link href={`/s/${f.slug}`}>{f.name}</Link>
                    <span className={k.muted}>Your fork</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {publicForks.length ? (
              <ul className={s.forks}>
                {publicForks.map((f) => (
                  <li key={f.slug}>
                    <Link href={`/s/${f.slug}`}>{f.name}</Link>
                    <span className={k.muted}>
                      {f.ownerHandle ? `by @${f.ownerHandle}` : ''} · {dateFmt.format(f.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {!mine.length && !publicForks.length ? (
              <p className={k.muted}>
                No public forks yet. Fork it to make it yours; the fork keeps a credit link back
                here.
              </p>
            ) : null}
          </section>
        </div>
      </div>
    </PullProvider>
  );
}
