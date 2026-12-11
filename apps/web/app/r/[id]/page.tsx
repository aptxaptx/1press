import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BeforeAfter } from '@/components/press/BeforeAfter';
import { CopyPrompt, CopyText } from '@/components/press/CopyPrompt';
import { LaneHeader } from '@/components/press/LaneHeader';
import { Marks } from '@/components/press/Marks';
import { ProgressStage } from '@/components/press/ProgressStage';
import { TasteTokensView } from '@/components/press/TasteTokensView';
import { resultView } from '@/lib/press/result';
import { siteOrigin } from '@/lib/press/site';
import { getPress } from '@/lib/press/store';
import { scoreVerdict } from '@/lib/press/validate';
import { getViewer } from '@/lib/press/viewer';
import styles from './page.module.css';

type Params = { params: Promise<{ id: string }> };

const MCP_INSTALL = 'claude mcp add --transport http 1press https://mcp.1press.com/mcp';

async function load(id: string) {
  const viewer = await getViewer();
  const row = await getPress(id, viewer);
  return { viewer, row };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const { row } = await load(id);
  if (!row) return { title: 'Not found · 1press', robots: { index: false, follow: false } };
  const view = await resultView(row);
  const origin = await siteOrigin();
  const title = `${view.title} · 1press`;
  const description =
    row.status === 'done' && row.score !== null
      ? `Taste score ${row.score}. See the before and after, the top fixes and the prompt that makes it match. Pressed on 1press.com.`
      : 'A Press my app result on 1press.';
  const image = {
    url: `${origin}/r/${row.id}/card/x`,
    width: 1200,
    height: 628,
    alt: `Before and after of ${view.subject} in a ${view.tasteLabel} taste`,
  };
  const ready = row.status === 'done';
  return {
    title,
    description,
    metadataBase: new URL(origin),
    alternates: { canonical: `/r/${row.id}` },
    robots: row.public && ready ? undefined : { index: false, follow: false },
    openGraph: {
      title: view.title,
      description,
      url: `/r/${row.id}`,
      siteName: '1press',
      type: 'website',
      images: ready ? [image] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: view.title,
      description,
      images: ready ? [image] : undefined,
    },
  };
}

export default async function ResultPage({ params }: Params) {
  const { id } = await params;
  const { viewer, row } = await load(id);
  if (!row) notFound();
  const view = await resultView(row);
  const retryHref = `/press?${new URLSearchParams({
    ...(row.input_url ? { url: row.input_url } : {}),
    taste: row.taste_id,
  })}`;

  if (row.status !== 'done') {
    return (
      <>
        <LaneHeader />
        <main className={styles.page}>
          <header className={styles.header}>
            <h1 className={styles.title}>Pressing {view.subject}</h1>
          </header>
          <ProgressStage id={row.id} status={row.status} retryHref={retryHref} />
        </main>
      </>
    );
  }

  const origin = await siteOrigin();
  const shareUrl = `${origin}/r/${row.id}`;
  const shareText = `${view.subject} pressed in a ${view.tasteLabel} taste on 1press. Score ${row.score ?? ''}.`;
  const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(row.created_at),
  );

  return (
    <>
      <LaneHeader />
      <main className={styles.page}>
        <header className={styles.header}>
          <h1 className={styles.title}>{view.title}</h1>
          <p className={styles.meta}>
            Pressed {date}.{' '}
            {view.inspiredBy ? `Inspired by ${view.inspiredBy}, not affiliated.` : null}
            {!row.public ? ' Only you can see this result.' : null}
          </p>
        </header>

        <section className={styles.hero} aria-label="Before and after">
          <div className={styles.compare}>
            {row.before_url && row.after_url ? (
              <BeforeAfter
                before={row.before_url}
                after={row.after_url}
                beforeAlt={`${view.subject} as it looks today`}
                afterAlt={`${view.subject} reprinted in a ${view.tasteLabel} taste`}
              />
            ) : (
              <p className={styles.missing}>The images for this press are not available.</p>
            )}
          </div>

          <aside className={styles.panel}>
            <div className={styles.score}>
              <p className={styles.scoreLabel}>Taste score</p>
              <p className={styles.scoreValue}>
                <span data-testid="press-score">{row.score ?? '–'}</span>
                <span className={styles.scoreMax}>/100</span>
              </p>
              {row.score !== null ? <p className={styles.verdict}>{scoreVerdict(row.score)}</p> : null}
            </div>
            {row.prompt ? (
              <div className={styles.prompt}>
                <CopyPrompt pressId={row.id} prompt={row.prompt} />
                <details className={styles.peek}>
                  <summary>See the prompt</summary>
                  <pre tabIndex={0}>{row.prompt}</pre>
                </details>
              </div>
            ) : null}
            <div className={styles.share}>
              <h2 className={styles.small}>Share</h2>
              <ul className={styles.shareList}>
                <li>
                  <a
                    href={`https://x.com/intent/post?${new URLSearchParams({ text: shareText, url: shareUrl })}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Post on X
                  </a>
                </li>
                <li>
                  <a
                    href={`https://www.linkedin.com/sharing/share-offsite/?${new URLSearchParams({ url: shareUrl })}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Share on LinkedIn
                  </a>
                </li>
              </ul>
              <p className={styles.downloads}>
                <span>Download card:</span>
                <a href={`/r/${row.id}/card/x?download=1`} download>
                  X
                </a>
                <a href={`/r/${row.id}/card/linkedin?download=1`} download>
                  LinkedIn
                </a>
                <a href={`/r/${row.id}/card/instagram?download=1`} download>
                  Instagram
                </a>
              </p>
            </div>
          </aside>
        </section>

        <section className={styles.section} aria-labelledby="marks-title">
          <div className={styles.sectionHead}>
            <h2 id="marks-title" className={styles.h2}>
              What holds it back
            </h2>
            <p className={styles.sub}>The top five marks, most serious first.</p>
          </div>
          <div className={styles.marksGrid}>
            <Marks marks={row.marks ?? []} />
            {row.before_mobile_url ? (
              <figure className={styles.phone}>
                <div className={styles.phoneFrame}>
                  <img
                    src={row.before_mobile_url}
                    alt={`${view.subject} on a phone, as it looks today`}
                    width={390}
                    height={844}
                    loading="lazy"
                  />
                </div>
                <figcaption>Today, on a phone</figcaption>
              </figure>
            ) : null}
          </div>
        </section>

        {view.tokens ? (
          <section className={styles.section} aria-labelledby="taste-title">
            <div className={styles.sectionHead}>
              <h2 id="taste-title" className={styles.h2}>
                The {view.tasteLabel} taste
              </h2>
              <p className={styles.sub}>
                {view.taste?.summary ?? 'The tokens this reprint uses.'}
              </p>
            </div>
            <TasteTokensView tokens={view.tokens} />
          </section>
        ) : null}

        <section className={styles.next} aria-labelledby="next-title">
          <div className={styles.nextText}>
            <h2 id="next-title" className={styles.h2}>
              Keep this taste in every screen
            </h2>
            <p className={styles.sub}>
              Add the 1press MCP to Claude Code and your AI can pull this taste, and any pattern in
              the library, while it builds.
            </p>
          </div>
          <div className={styles.snippet}>
            <code>{MCP_INSTALL}</code>
            <CopyText text={MCP_INSTALL} label="Copy the MCP install command" />
          </div>
          {!viewer.userId ? (
            <p className={styles.signup}>
              <a href={`/signin?next=/r/${row.id}`}>Sign up free</a> to save this press and get 10
              presses a day.
            </p>
          ) : null}
        </section>
      </main>
    </>
  );
}
