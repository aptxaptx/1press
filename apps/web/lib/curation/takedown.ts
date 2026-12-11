'use server';

import { headers } from 'next/headers';
import { anonClaims, as } from '@1press/db';
import { allow } from '@/lib/auth/limit';
import { normalizeEmail } from '@/lib/auth/tokens';

export interface TakedownState {
  ok?: boolean;
  error?: string;
  /** Echoed back so a validation error does not clear the form (React resets it). */
  values?: Record<'contact' | 'name' | 'url' | 'reason', string> & { confirm: boolean };
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Anyone may file; rows are readable only by admins (RLS takedown_admin). */
export async function fileTakedown(_prev: TakedownState, form: FormData): Promise<TakedownState> {
  const contact = normalizeEmail(String(form.get('contact') ?? ''));
  const url = String(form.get('url') ?? '').trim();
  const reason = String(form.get('reason') ?? '').trim();
  const name = String(form.get('name') ?? '')
    .trim()
    .slice(0, 120);
  const values = {
    contact: String(form.get('contact') ?? ''),
    name,
    url,
    reason: String(form.get('reason') ?? ''),
    confirm: form.get('confirm') === 'on',
  };
  const fail = (error: string): TakedownState => ({ error, values });
  if (!contact) return fail('Enter an email address we can reply to.');
  if (!/^https?:\/\/\S+$/i.test(url) || url.length > 500)
    return fail('Paste the full 1press link of the item, starting with https://.');
  if (reason.length < 10) return fail('Tell us briefly what is yours and what you want done.');
  if (form.get('confirm') !== 'on') return fail('Confirm that the information is accurate.');
  const ip = ((await headers()).get('x-forwarded-for') ?? 'local').split(',')[0]!.trim();
  // Per network in production only, as for sign-in: local runs share one address.
  if (process.env.NODE_ENV === 'production' && !allow(`takedown:${ip}`, 10, 60 * 60_000))
    return fail('Too many requests. Write to legal@1press.com instead.');
  const itemId = UUID.exec(url)?.[0] ?? null;
  await as(
    anonClaims,
    (sql) => sql`
    insert into takedown_requests (contact, url, item_id, reason)
    values (${contact}, ${url}, ${itemId}, ${(name ? `${name}: ` : '') + reason.slice(0, 4000)})`,
  );
  return { ok: true };
}
