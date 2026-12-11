'use server';

import { revalidatePath } from 'next/cache';
import { as, userClaims } from '@1press/db';
import { requireUser } from '@/lib/auth';
import { newApiKey } from '@/lib/auth/tokens';

export interface KeyState {
  error?: string;
  /** The full key, shown once right after creation. */
  created?: { name: string; key: string };
}

const MAX_ACTIVE_KEYS = 10;

/** Same pepper as the Rust service (API_KEY_PEPPER); its dev default outside production. */
function pepper(): string {
  const p = process.env.API_KEY_PEPPER;
  if (p) return p;
  if (process.env.NODE_ENV === 'production') throw new Error('API_KEY_PEPPER must be set');
  return 'dev-pepper-not-secret';
}

export async function createApiKey(_prev: KeyState, form: FormData): Promise<KeyState> {
  const user = await requireUser('/me/keys');
  const name = String(form.get('name') ?? '')
    .trim()
    .slice(0, 60);
  if (!name) return { error: 'Give the key a name, like "Cursor at work".' };
  const key = newApiKey(pepper());
  const result = await as(userClaims(user.id), async (sql) => {
    const [row] = await sql<{ n: number }[]>`
      select count(*)::int as n from api_keys where user_id = ${user.id} and revoked_at is null`;
    if ((row?.n ?? 0) >= MAX_ACTIVE_KEYS) return 'limit' as const;
    await sql`insert into api_keys (user_id, name, prefix, secret_hash, scopes)
      values (${user.id}, ${name}, ${key.prefix}, ${key.hash}, ${['read']})`;
    return 'ok' as const;
  });
  if (result === 'limit')
    return { error: `You have ${MAX_ACTIVE_KEYS} active keys. Revoke one to make another.` };
  revalidatePath('/me/keys');
  return { created: { name, key: key.full } };
}

export async function revokeApiKey(form: FormData): Promise<void> {
  const user = await requireUser('/me/keys');
  const id = String(form.get('id') ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  await as(
    userClaims(user.id),
    (sql) =>
      sql`update api_keys set revoked_at = now(), updated_at = now()
      where id = ${id} and user_id = ${user.id} and revoked_at is null`,
  );
  revalidatePath('/me/keys');
}
