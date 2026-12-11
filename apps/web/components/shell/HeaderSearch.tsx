'use client';

import { useRouter } from 'next/navigation';
import { SearchField } from '@1press/ui';
import s from './Header.module.css';

/** Header search. Submits to the library; the full Cmd+K palette replaces this in P1-24. */
export function HeaderSearch() {
  const router = useRouter();
  return (
    <form
      role="search"
      className={s.search}
      onSubmit={(e) => {
        e.preventDefault();
        const q = new FormData(e.currentTarget).get('q');
        router.push(q ? `/library?q=${encodeURIComponent(String(q))}` : '/library');
      }}
    >
      <SearchField name="q" />
    </form>
  );
}
