/** Log a Copy prompt on a press result as a pull (CLAUDE.md section 29: pulls table). */
import { db } from '@1press/db';

export async function logPressPull(args: {
  pressId: string;
  userId: string | null;
  visitorHash: string | null;
  client?: string | null;
}): Promise<void> {
  await db()`
    insert into public.pulls (item_type, item_id, user_id, visitor_hash, source, client)
    values ('press', ${args.pressId}, ${args.userId}, ${args.visitorHash}, 'copy', ${args.client ?? null})
  `;
}
