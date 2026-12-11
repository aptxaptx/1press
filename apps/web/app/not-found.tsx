import Link from 'next/link';
import { buttonClass, ErrorState } from '@1press/ui';
import { StatePanel } from '@/components/page/StatePanel';

export const metadata = { title: 'Page not found', robots: { index: false } };

export default function NotFound() {
  return (
    <StatePanel
      art={<ErrorState size={180} />}
      title="This page is not here"
      actions={
        <>
          <Link href="/library" className={buttonClass('primary')}>
            Browse the library
          </Link>
          <Link href="/" className={buttonClass('secondary')}>
            Go home
          </Link>
        </>
      }
    >
      <p>The link may be old, or the screen was taken down at its maker&apos;s request.</p>
    </StatePanel>
  );
}
