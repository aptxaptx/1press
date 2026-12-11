import type { Metadata } from 'next';
import Link from 'next/link';
import k from '@/components/community/kit.module.css';
import { myBrands } from '@/lib/community/brand';
import { startBrand } from '@/lib/community/brandActions';
import { asViewer } from '@/lib/community/db';
import { currentUser } from '@/lib/community/session';
import s from './brand.module.css';

export const metadata: Metadata = {
  title: 'Brand builder',
  description:
    'Turn a short brief and the patterns you love into a palette, type pairing, logo, voice and a full design system your AI can follow. Free in beta.',
  alternates: { canonical: '/brand' },
};

const STEPS = [
  ['Brief', 'Name, what it does, who it is for, three words for the feel, who not to look like.'],
  ['Taste picks', 'Choose 5 to 10 patterns or systems you love.'],
  ['Generate', 'Palette, type pairing, logo concepts, voice and a full design system.'],
  ['Refine', 'Warm to cool, dense to airy, sharp to round. Regenerate any part.'],
  ['Ship', 'Exports, a brand sheet, logo files, and your AI follows the brand.'],
] as const;

function status(b: { generated: boolean; shipped: boolean; active: boolean }) {
  if (b.active) return { label: 'Active in your AI', muted: false };
  if (b.shipped) return { label: 'Shipped', muted: false };
  if (b.generated) return { label: 'Generated', muted: true };
  return { label: 'Draft', muted: true };
}

export default async function BrandHome() {
  const user = await currentUser();
  const brands = user ? await asViewer(user, (sql) => myBrands(sql, user.id)) : [];

  return (
    <div className={k.page}>
      <header className={k.header}>
        <h1 className={k.title}>Brand builder</h1>
        <p className={k.lede}>
          An affordable designer for founders. Answer five questions, pick the work you admire, and
          leave with a brand and a design system your AI follows on every new screen.
        </p>
        <div className={k.row}>
          {user ? (
            <form action={startBrand}>
              <button className={k.button} type="submit">
                Start a brand
              </button>
            </form>
          ) : (
            <Link className={k.button} href="/signin?next=%2Fbrand">
              Sign in to start a brand
            </Link>
          )}
          <span className={k.muted}>Free in beta. Takes about 10 minutes.</span>
        </div>
      </header>

      {user && brands.length ? (
        <section className={k.section} aria-labelledby="your-brands">
          <h2 id="your-brands" className={k.h2}>
            Your brands
          </h2>
          <ul className={s.list}>
            {brands.map((b) => {
              const st = status(b);
              return (
                <li key={b.id}>
                  <Link className={`${k.card} ${s.brandCard}`} href={`/brand/${b.id}`}>
                    <span className={s.swatches} aria-hidden="true">
                      {(b.swatches.length ? b.swatches : ['var(--surface-sunk)']).map((c, i) => (
                        <span key={i} style={{ background: c }} />
                      ))}
                    </span>
                    <span className={s.brandName}>{b.name}</span>
                    <span className={k.muted}>{b.feel || 'No feel words yet'}</span>
                    <span className={st.muted ? k.pillMuted : k.pill}>{st.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section className={k.section} aria-labelledby="how">
        <h2 id="how" className={k.h2}>
          How it works
        </h2>
        <ol className={s.steps}>
          {STEPS.map(([title, body], i) => (
            <li key={title} className={s.step}>
              <span className={s.stepNum} aria-hidden="true">
                {i + 1}
              </span>
              <div>
                <h3 className={s.stepTitle}>{title}</h3>
                <p className={k.muted}>{body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
