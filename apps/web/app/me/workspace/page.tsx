import type { Metadata } from 'next';
import Link from 'next/link';
import { ButtonLink } from '@1press/ui';
import { accountMcpUrl, workspaceSystems, workspaceUserId } from './_data';
import s from './page.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Workspace',
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<{ done?: string; error?: string }> };

export default async function WorkspacePage({ searchParams }: Props) {
  const { done, error } = await searchParams;
  const userId = await workspaceUserId();
  if (!userId) {
    return (
      <main className={s.page}>
        <h1 className={s.title}>Workspace</h1>
        <p className={s.lead}>
          Sign in to choose the design system your AI tools follow on every new screen.
        </p>
        <div>
          <ButtonLink href="/signin?next=/me/workspace" variant="primary">
            Sign in
          </ButtonLink>
        </div>
      </main>
    );
  }

  const systems = await workspaceSystems(userId);
  const active = systems.find((x) => x.active) ?? null;
  const command = `claude mcp add --transport http 1press ${accountMcpUrl()}`;

  return (
    <main className={s.page}>
      <header className={s.header}>
        <h1 className={s.title}>Workspace</h1>
        <p className={s.lead}>
          Your active system is what get_my_system returns in Claude, ChatGPT, Cursor and every
          other connected tool, so new screens follow it.
        </p>
      </header>

      {done || error ? (
        <p className={error ? s.error : s.notice} role="status">
          {error
            ? 'That system cannot be made active.'
            : done === 'cleared'
              ? 'No active system now.'
              : 'Active system updated.'}
        </p>
      ) : null}

      <section className={s.active} aria-labelledby="active-h">
        <h2 id="active-h" className={s.label}>
          Active system
        </h2>
        {active ? (
          <div className={s.activeBody}>
            <p className={s.activeName}>
              <Link href={`/s/${active.slug}`}>{active.name}</Link>
              {active.version ? <span className={s.meta}> v{active.version}</span> : null}
            </p>
            {active.description ? <p className={s.meta}>{active.description}</p> : null}
            <form method="post" action="/me/workspace/active">
              <input type="hidden" name="system" value="none" />
              <button type="submit" className={s.quiet}>
                Clear
              </button>
            </form>
          </div>
        ) : (
          <p className={s.meta}>None yet. Pick one below, or browse design systems.</p>
        )}
      </section>

      <section aria-labelledby="connect-h" className={s.section}>
        <h2 id="connect-h" className={s.h2}>
          Connect your AI tool
        </h2>
        <p className={s.meta}>Claude Code, one command. Other tools: see the MCP docs.</p>
        <pre className={s.code}>
          <code>{command}</code>
        </pre>
        <p className={s.meta}>
          <Link href="/docs/mcp">Setup for Claude, ChatGPT, Cursor, VS Code and more</Link>
        </p>
      </section>

      <section aria-labelledby="choose-h" className={s.section}>
        <h2 id="choose-h" className={s.h2}>
          Choose a system
        </h2>
        {systems.length === 0 ? (
          <p className={s.meta}>
            Systems you make, fork or pull show up here. <Link href="/systems">Browse systems</Link>{' '}
            or <Link href="/studio">make your own</Link>.
          </p>
        ) : (
          <ul className={s.list}>
            {systems.map((x) => (
              <li key={x.id} className={s.row}>
                <div className={s.rowText}>
                  <Link href={`/s/${x.slug}`} className={s.rowName}>
                    {x.name}
                  </Link>
                  <span className={s.meta}>
                    {x.own ? (x.visibility === 'private' ? 'Yours, private' : 'Yours') : 'Pulled'}
                    {x.version ? ` · v${x.version}` : ''}
                  </span>
                </div>
                {x.active ? (
                  <span className={s.badge}>Active</span>
                ) : (
                  <form method="post" action="/me/workspace/active">
                    <input type="hidden" name="system" value={x.id} />
                    <button type="submit" className={s.choose}>
                      Make active
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
