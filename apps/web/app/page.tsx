import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonClass, CodeBlock, PressMascot } from '@1press/ui';
import { Container } from '@/components/page/Container';
import { Grid } from '@/components/library/Grid';
import { homeData, type HomeData } from '@/lib/library/home';
import { popularHubs } from '@/lib/seo/hubs';
import s from './page.module.css';

export const revalidate = 300;

export const metadata: Metadata = { alternates: { canonical: '/' } };

async function load(): Promise<HomeData | null> {
  try {
    return await homeData();
  } catch (e) {
    // A build without a database still renders the hero; the page revalidates once data is up.
    console.error('home: data unavailable', (e as Error).message);
    return null;
  }
}

export default async function Home() {
  const [data, hubs] = await Promise.all([load(), popularHubs()]);
  return (
    <>
      <Container>
        <section className={s.hero}>
          <div className={s.copy}>
            <h1 className={s.title}>Taste, in one press.</h1>
            <p className={s.lede}>
              Real screens from great apps, with why they work. Pull any of them into whatever your
              AI builds.
            </p>
            <form action="/press" className={s.press}>
              <label htmlFor="press-url" className="visually-hidden">
                Your app&apos;s link
              </label>
              <input
                id="press-url"
                name="url"
                type="url"
                inputMode="url"
                placeholder="https://your-app.com"
                className={s.input}
              />
              <button type="submit" className={buttonClass('primary')}>
                Press my app
              </button>
            </form>
            <p className={s.alt}>
              See your app reprinted in a great taste. Or{' '}
              <Link href="/library">browse the library</Link>
              {data && ` of ${data.totals.screens.toLocaleString('en-US')} screens`}.
            </p>
          </div>
          <PressMascot size={240} className={s.art} />
        </section>
      </Container>

      {data && data.featured.length > 0 && (
        <Container>
          <section className={s.section} aria-labelledby="featured">
            <div className={s.sectionHead}>
              <h2 id="featured" className={s.h2}>
                Featured this week
              </h2>
              <Link href="/library?sort=pulled">All patterns</Link>
            </div>
            <ul className={s.featured}>
              {data.featured.map((p, i) => (
                <li key={p.slug}>
                  <Link href={`/p/${p.slug}`} className={s.feature}>
                    <img
                      src={p.thumbUrl}
                      alt={`${p.appName}: ${p.title}`}
                      width={640}
                      height={400}
                      className={s.featureImg}
                      // The first row is above the fold on desktop and holds the LCP image.
                      loading={i < 3 ? 'eager' : 'lazy'}
                      fetchPriority={i === 0 ? 'high' : undefined}
                      decoding="async"
                    />
                    <span className={s.featureApp}>{p.appName}</span>
                    <span className={s.featureTitle}>{p.title}</span>
                    {p.firstWhy && <span className={s.featureWhy}>Why it works: {p.firstWhy}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </Container>
      )}

      {data && data.trending.length > 0 && (
        <Container wide>
          <section className={s.section} aria-labelledby="trending">
            <div className={`${s.sectionHead} ${s.wideHead}`}>
              <h2 id="trending" className={s.h2}>
                Trending in the library
              </h2>
              <Link href="/library">Browse everything</Link>
            </div>
            <Grid items={data.trending} />
          </section>
        </Container>
      )}

      {hubs.length > 0 && (
        <Container>
          <section className={s.section} aria-labelledby="examples">
            <h2 id="examples" className={s.h2}>
              Popular examples
            </h2>
            <p className={s.note}>Every screen type, flow and element with enough real examples.</p>
            <ul className={s.apps}>
              {hubs.map((h) => (
                <li key={h.href}>
                  <Link href={h.href} className={s.appChip}>
                    {h.name}
                    <span className={s.appCount}>{h.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </Container>
      )}

      <Container>
        <section className={`${s.section} ${s.mcp}`} aria-labelledby="mcp">
          <div className={s.mcpCopy}>
            <h2 id="mcp" className={s.h2}>
              Taste inside your AI
            </h2>
            <p>
              Add the 1press MCP to Claude, ChatGPT or Cursor. Your AI searches the library, reads
              why a pattern works and follows its tokens, with credit to who made it.
            </p>
            <Link href="/docs/mcp" className={buttonClass('secondary')}>
              Set up the MCP
            </Link>
          </div>
          <CodeBlock
            code={'claude mcp add --transport http 1press https://mcp.1press.com/mcp'}
            label="Claude Code"
          />
        </section>

        {data && data.apps.length > 0 && (
          <section className={s.section} aria-labelledby="apps">
            <h2 id="apps" className={s.h2}>
              Captured from {data.totals.apps} apps
            </h2>
            <p className={s.note}>Every screen credits the team that made it.</p>
            <ul className={s.apps}>
              {data.apps.map((a) => (
                <li key={a.slug}>
                  <Link href={`/a/${a.slug}`} className={s.appChip}>
                    {a.name}
                    <span className={s.appCount}>{a.screens}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </Container>
    </>
  );
}
