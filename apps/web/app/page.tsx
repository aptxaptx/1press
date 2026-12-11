import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonClass } from '@1press/ui';
import { HeroInstall } from '@/components/home/HeroInstall';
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
  const [data, hubs] = await Promise.all([load(), popularHubs(12).catch(() => [])]);
  const screensCol = hubs.filter((h) => h.href.startsWith('/examples/')).slice(0, 5);
  const flowsCol = hubs.filter((h) => h.href.startsWith('/flows/')).slice(0, 5);
  const elementsCol = hubs.filter((h) => h.href.startsWith('/ui-elements/')).slice(0, 5);
  const appsCol = (data?.apps ?? [])
    .slice(0, 5)
    .map((a) => ({ name: a.name, href: `/a/${a.slug}` }));
  const columns = [
    { label: 'Apps', links: appsCol, all: '/library' },
    { label: 'Screens', links: screensCol, all: '/examples' },
    { label: 'UI Elements', links: elementsCol, all: '/examples' },
    { label: 'Flows', links: flowsCol, all: '/flows' },
  ].filter((c) => c.links.length > 0);

  return (
    <div className={s.page}>
      <section className={s.hero}>
        <div className={s.heroCopy}>
          <h1 className={s.title}>
            Taste, in one press.
            <em className={s.titleAccent}>Real screens for whatever your AI builds.</em>
          </h1>
          <p className={s.lede}>
            The open design reference library
            {data && ` of ${data.totals.screens.toLocaleString('en-US')} real screens`}, free to
            browse and one line from your AI.
          </p>
          <div className={s.ctas}>
            <Link href="/library" className={s.primary}>
              Browse for free <span aria-hidden="true">›</span>
            </Link>
            <Link href="/press" className={s.ghost}>
              Press my app
            </Link>
          </div>
        </div>
        <div className={s.art}>
          <img
            src="/illustrations/hero.webp"
            alt="A smiling hot-air balloon lifts a phone of app screens over floating islands of interface cards, while the little 1press printing press waves"
            width={1108}
            height={875}
            className={`${s.artImg} ${s.artLight}`}
            fetchPriority="high"
          />
          <img
            src="/illustrations/hero-night.webp"
            alt=""
            aria-hidden="true"
            width={1108}
            height={875}
            className={`${s.artImg} ${s.artDark}`}
            loading="lazy"
          />
        </div>
      </section>

      <section className={s.agents} aria-labelledby="agents">
        <div className={s.agentsCopy}>
          <h2 id="agents" className={s.h2Serif}>
            Works with the AI you already use
          </h2>
          <p className={s.sub2}>
            Add the 1press MCP for the live library, or the Skill for taste rules that work offline.
            Pick your tool, copy one line.
          </p>
          <Link href="/docs/mcp" className={s.link}>
            See every install <span aria-hidden="true">→</span>
          </Link>
        </div>
        <HeroInstall />
      </section>

      {columns.length > 0 && (
        <nav className={s.index} aria-label="Browse the library">
          {columns.map((c) => (
            <div key={c.label} className={s.col}>
              <p className={s.colLabel}>{c.label}</p>
              <ul className={s.colList}>
                {c.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className={s.colLink}>
                      {l.name.charAt(0).toUpperCase() + l.name.slice(1)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      )}

      <div className={s.controls}>
        <div className={s.tabs} role="list">
          <Link href="/" className={s.tab} aria-current="page" role="listitem">
            Trending
          </Link>
          <Link href="/library?sort=new" className={s.tab} role="listitem">
            Latest
          </Link>
          <Link href="/library?sort=pulled" className={s.tab} role="listitem">
            Most pulled
          </Link>
          <Link href="/flows" className={s.tab} role="listitem">
            Flows
          </Link>
        </div>
        <Link href="/library" className={s.filter}>
          <svg
            viewBox="0 0 20 20"
            width="18"
            height="18"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          >
            <path d="M3 6h8M15 6h2M3 14h2M9 14h8" />
            <circle cx="13" cy="6" r="2" />
            <circle cx="7" cy="14" r="2" />
          </svg>
          Filter
        </Link>
      </div>

      <form action="/press" className={s.banner}>
        <span className={s.badge}>FREE</span>
        <label htmlFor="press-url" className={s.bannerText}>
          Press your own app: paste its link and see it reprinted in great taste
        </label>
        <input
          id="press-url"
          name="url"
          type="url"
          inputMode="url"
          placeholder="https://your-app.com"
          className={s.input}
        />
        <button type="submit" className={buttonClass('primary', 'md')}>
          Press my app
        </button>
      </form>

      {data && data.trending.length > 0 && (
        <section aria-label="Trending screens">
          <Grid items={data.trending} />
        </section>
      )}

      {data && data.featured.length > 0 && (
        <section className={s.section} aria-labelledby="featured">
          <div className={s.sectionHead}>
            <h2 id="featured" className={s.h2}>
              Featured this week
            </h2>
            <Link href="/library?sort=pulled" className={s.more}>
              All patterns
            </Link>
          </div>
          <ul className={s.featured}>
            {data.featured.map((p, i) => (
              <li key={p.slug}>
                <Link href={`/p/${p.slug}`} className={s.feature}>
                  <span className={s.tile}>
                    <img
                      src={p.thumbUrl}
                      alt={`${p.appName}: ${p.title}`}
                      width={640}
                      height={400}
                      className={s.featureImg}
                      loading={i < 3 ? 'eager' : 'lazy'}
                      decoding="async"
                    />
                  </span>
                  <span className={s.info}>
                    <span className={s.icon} aria-hidden="true">
                      {p.appName.charAt(0)}
                    </span>
                    <span className={s.text}>
                      <span className={s.name}>{p.appName}</span>
                      <span className={s.sub}>{p.title}</span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
