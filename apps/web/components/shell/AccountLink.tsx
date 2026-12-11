'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';

const HINT = /(?:^|;\s*)op_signed_in=1(?:;|$)/;
const subscribe = () => () => {};
const signedIn = () => HINT.test(document.cookie);

/**
 * "Sign in" or "Account". The header stays static (D-31), so the server never reads cookies here;
 * a non-secret hint cookie set at sign-in tells the browser which link to show.
 */
export function AccountLink({ className, onClick }: { className?: string; onClick?: () => void }) {
  const on = useSyncExternalStore(subscribe, signedIn, () => false);
  return on ? (
    <Link href="/me" className={className} onClick={onClick}>
      Account
    </Link>
  ) : (
    <Link href="/signin" className={className} onClick={onClick}>
      Sign in
    </Link>
  );
}
