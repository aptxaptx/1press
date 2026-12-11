'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { track } from '@/lib/community/analytics';

/**
 * Sends the funnel "visit" event on every route change (P9-09). Main mounts it once in the root
 * layout: <Analytics />. Renders nothing; sets no cookies.
 */
export function Analytics() {
  const path = usePathname();
  useEffect(() => {
    if (!path) return;
    let referrer_host: string | undefined;
    try {
      const r = document.referrer ? new URL(document.referrer) : null;
      if (r && r.host !== location.host) referrer_host = r.host;
    } catch {
      referrer_host = undefined;
    }
    // Paths only: ids in the URL are public item ids, never personal data.
    track('visit', { path: path.slice(0, 200), ...(referrer_host ? { referrer_host } : {}) });
  }, [path]);
  return null;
}
