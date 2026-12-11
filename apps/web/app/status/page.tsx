import type { Metadata } from 'next';
import { db } from '@1press/db';
import { Prose } from '@/components/page/Prose';
import { site } from '@/lib/site';
import s from './status.module.css';

export const metadata: Metadata = {
  title: 'Status',
  description:
    'Live status of the 1press website, database, search and MCP service, and the Explorer.',
  alternates: { canonical: '/status' },
};
export const revalidate = 60;

type State = 'up' | 'degraded' | 'down';
interface Check {
  name: string;
  state: State;
  detail: string;
}

const LABEL: Record<State, string> = { up: 'Working', degraded: 'Slow or partial', down: 'Down' };

async function timed<T>(fn: () => Promise<T>): Promise<{ ms: number; value: T | null }> {
  const t = performance.now();
  try {
    const value = await fn();
    return { ms: Math.round(performance.now() - t), value };
  } catch {
    return { ms: Math.round(performance.now() - t), value: null };
  }
}

async function checks(): Promise<Check[]> {
  const out: Check[] = [{ name: 'Website', state: 'up', detail: 'Serving pages' }];

  const database = await timed(() => db()`select 1`);
  out.push({
    name: 'Database',
    state: database.value ? (database.ms > 500 ? 'degraded' : 'up') : 'down',
    detail: database.value ? `Answered in ${database.ms} ms` : 'Not reachable',
  });

  const api = process.env.SEARCH_API_URL;
  if (api) {
    const health = await timed(() =>
      fetch(`${api.replace(/\/$/, '')}/health`, { signal: AbortSignal.timeout(2000) }).then((r) =>
        r.ok ? true : Promise.reject(new Error(String(r.status))),
      ),
    );
    out.push({
      name: 'Search, API and MCP',
      state: health.value ? (health.ms > 800 ? 'degraded' : 'up') : 'down',
      detail: health.value
        ? `Answered in ${health.ms} ms`
        : 'Not reachable; the website falls back to its own search',
    });
  } else {
    out.push({
      name: 'Search, API and MCP',
      state: 'degraded',
      detail: 'Not deployed yet; the website uses its own search',
    });
  }

  if (database.value) {
    const jobs = await timed(
      () =>
        db()<{ done: number; failed: number }[]>`
        select count(*) filter (where status = 'done')::int as done,
               count(*) filter (where status in ('failed', 'dead'))::int as failed
        from explorer_jobs where updated_at > now() - interval '1 day'`,
    );
    const row = jobs.value?.[0];
    if (row) {
      const total = row.done + row.failed;
      const rate = total ? row.failed / total : 0;
      out.push({
        name: 'Explorer',
        state: total === 0 ? 'up' : rate > 0.25 ? 'degraded' : 'up',
        detail: total
          ? `${row.done} jobs done, ${row.failed} failed in the last day`
          : 'Idle in the last day',
      });
    }
  }
  return out;
}

export default async function StatusPage() {
  const list = await checks();
  const worst: State = list.some((c) => c.state === 'down')
    ? 'down'
    : list.some((c) => c.state === 'degraded')
      ? 'degraded'
      : 'up';
  return (
    <Prose
      title="Status"
      lede={
        worst === 'up'
          ? 'Everything is working.'
          : worst === 'degraded'
            ? 'Some parts are slow or partial.'
            : 'Part of 1press is down. We are on it.'
      }
      sections={[
        {
          id: 'now',
          title: 'Right now',
          body: (
            <ul className={s.list}>
              {list.map((c) => (
                <li key={c.name} className={s.row}>
                  <span className={s.name}>{c.name}</span>
                  <span className={s.state} data-state={c.state}>
                    {LABEL[c.state]}
                  </span>
                  <span className={s.detail}>{c.detail}</span>
                </li>
              ))}
            </ul>
          ),
        },
        {
          id: 'report',
          title: 'Report a problem',
          body: (
            <p>
              Something broken that is not listed here? Write to{' '}
              <a href={`mailto:${site.email}`}>{site.email}</a>. Checked every minute.
            </p>
          ),
        },
      ]}
    />
  );
}
