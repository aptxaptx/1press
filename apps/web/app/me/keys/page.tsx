import type { Metadata } from 'next';
import Link from 'next/link';
import { as, userClaims } from '@1press/db';
import { requireUser } from '@/lib/auth';
import { revokeApiKey } from '@/lib/account/keys';
import { AccountNav } from '../AccountNav';
import { CreateKeyForm } from './CreateKeyForm';
import s from '../account.module.css';

export const metadata: Metadata = { title: 'API keys', robots: { index: false } };
export const dynamic = 'force-dynamic';

interface KeyRow {
  id: string;
  name: string;
  prefix: string;
  created_at: Date;
  last_used_at: Date | null;
}

const day = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

export default async function KeysPage() {
  const user = await requireUser('/me/keys');
  const keys = await as(
    userClaims(user.id),
    (sql) =>
      sql<KeyRow[]>`select id, name, prefix, created_at, last_used_at from api_keys
      where user_id = ${user.id} and revoked_at is null order by created_at desc`,
  );
  return (
    <div className={s.layout}>
      <AccountNav current="/me/keys" role={user.role} />
      <div className={s.main}>
        <header className={s.header}>
          <h1 className={s.title}>API keys</h1>
          <p className={s.lede}>
            Use a key with the REST API and the MCP for higher limits. Send it as{' '}
            <code>Authorization: Bearer 1p_…</code>. See the <Link href="/docs/api">API docs</Link>.
          </p>
        </header>
        <CreateKeyForm />
        {keys.length ? (
          <table className={s.table}>
            <caption className="visually-hidden">Active API keys</caption>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Key</th>
                <th scope="col">Created</th>
                <th scope="col">Last used</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k.id}>
                  <td>{k.name}</td>
                  <td>
                    <code>1p_{k.prefix}_…</code>
                  </td>
                  <td>{day.format(k.created_at)}</td>
                  <td>{k.last_used_at ? day.format(k.last_used_at) : 'Never'}</td>
                  <td>
                    <form action={revokeApiKey}>
                      <input type="hidden" name="id" value={k.id} />
                      <button type="submit" className={s.revoke} aria-label={`Revoke ${k.name}`}>
                        Revoke
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className={s.muted}>No active keys.</p>
        )}
      </div>
    </div>
  );
}
