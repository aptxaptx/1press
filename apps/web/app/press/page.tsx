import type { Metadata } from 'next';
import { SURPRISE_ID, getBuiltinTaste, type Taste } from '@1press/taste/press/index';
import { checkPressLimit } from '@1press/taste/press/limits';
import { PressForm, type TasteOption } from '@/components/press/PressForm';
import { RecentList } from '@/components/press/RecentList';
import { LIMIT_COPY } from '@/lib/press/copy';
import { countPressesToday, recentPublicPresses } from '@/lib/press/store';
import { listTastes } from '@/lib/press/tastes';
import { getViewer } from '@/lib/press/viewer';
import { getVisitor } from '@/lib/press/visitor';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Press my app · 1press',
  description:
    'Paste a link to your app and see it reprinted in a great taste, with a score, the top five fixes and one prompt that makes the real app match.',
  alternates: { canonical: '/press' },
};

const option = (t: Taste): TasteOption => {
  const p = t.tokens.color[t.tokens.scheme];
  return {
    id: t.id,
    label: t.label,
    summary: t.traits.slice(0, 3).join(', '),
    swatches: [p.canvas, p.ink, p.accent, p.accentSoft],
    group: t.kind === 'system' ? 'system' : 'builtin',
  };
};

function hostOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function PressPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  // A missing PRESS_HASH_SECRET must not take the page down: the press action refuses on its own.
  const [viewer, visitor, tastes] = await Promise.all([
    getViewer(),
    getVisitor().catch((e: unknown) => {
      console.error('press: visitor unavailable', (e as Error).message);
      return null;
    }),
    listTastes(),
  ]);
  const recent = await recentPublicPresses().catch(() => []);
  const used = visitor ? await countPressesToday(viewer, visitor) : 0;
  const decision = checkPressLimit({ isMember: viewer.isMember, usedToday: used });

  const options: TasteOption[] = [
    ...tastes.builtin.map(option),
    {
      id: SURPRISE_ID,
      label: 'Surprise me',
      summary: 'We pick the taste closest to your app',
      swatches: ['#f3f2fa', '#1c1b3a', '#5b45e0', '#ebe7ff'],
      group: 'surprise',
    },
    ...tastes.systems.map(option),
  ];
  const wanted = first(sp.taste);
  const initialTaste = options.some((o) => o.id === wanted)
    ? wanted
    : (getBuiltinTaste('linear')?.id ?? SURPRISE_ID);
  const limitParam = first(sp.limit);
  const limitReason =
    limitParam === 'signup' || limitParam === 'tomorrow'
      ? limitParam
      : decision.allowed
        ? null
        : decision.reason;

  return (
    <>
      <div className={styles.page}>
        <div className={styles.intro}>
          <h1 className={styles.title}>Press my app</h1>
          <p className={styles.lede}>
            Paste your app&apos;s link and pick a taste. We reprint it, score it and give you one
            prompt that makes the real app match.
          </p>
        </div>
        <PressForm
          tastes={options}
          initialTaste={initialTaste}
          initialUrl={first(sp.url).slice(0, 2048)}
          initialError={first(sp.error).slice(0, 200) || null}
          limitMessage={limitReason ? LIMIT_COPY[limitReason] : null}
          limitReason={limitReason}
          remaining={decision.remaining}
          limit={decision.limit}
          isMember={viewer.isMember}
        />
        <p className={styles.fine}>
          Public sites only. Reprints are inspired by each taste and never reuse logos. Results are
          public and shareable unless you choose otherwise.
        </p>
        <RecentList
          title="Recent presses"
          items={recent.map((r) => ({
            href: `/r/${r.id}`,
            label: hostOf(r.input_url) ?? 'Screenshot',
            meta: [
              getBuiltinTaste(r.taste_id)?.name ?? null,
              r.score != null ? `score ${Math.round(r.score)}` : null,
            ]
              .filter(Boolean)
              .join(' · '),
          }))}
        />
      </div>
    </>
  );
}
