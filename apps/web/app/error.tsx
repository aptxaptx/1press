'use client';

import { useEffect } from 'react';
import { Button, ErrorState } from '@1press/ui';
import { StatePanel } from '@/components/page/StatePanel';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <StatePanel
      art={<ErrorState size={180} />}
      title="The press jammed"
      actions={
        <Button variant="primary" onClick={reset}>
          Try again
        </Button>
      }
    >
      <p>
        Something broke on our side. It has been logged{error.digest ? ` as ${error.digest}` : ''}.
      </p>
    </StatePanel>
  );
}
