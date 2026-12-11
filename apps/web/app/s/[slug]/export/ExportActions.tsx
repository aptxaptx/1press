'use client';

import { useState } from 'react';
import { pullSystem } from '@/lib/community/actions/systems';
import k from '@/components/community/kit.module.css';
import s from './export.module.css';

/** Copy or download one export. Both log a pull with source export and the version. */
export function ExportActions({
  systemId,
  versionId,
  body,
  filename,
  href,
}: {
  systemId: string;
  versionId: string;
  body: string;
  filename: string;
  href: string;
}) {
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, setPending] = useState(false);

  async function copy() {
    setPending(true);
    let copied = true;
    try {
      await navigator.clipboard.writeText(body);
    } catch {
      copied = false;
    }
    const res = await pullSystem(systemId, versionId, 'export');
    setPending(false);
    if (!res.ok) setStatus({ text: res.error, error: true });
    else
      setStatus({
        text: copied ? `${filename} copied.` : 'Pull logged. Select the text below to copy it.',
        error: false,
      });
  }

  return (
    <div className={s.actions}>
      <button
        type="button"
        className={k.button}
        onClick={() => void copy()}
        disabled={pending}
        data-testid="export-copy"
      >
        Copy {filename}
      </button>
      <a
        className={k.buttonSecondary}
        href={href}
        download={filename}
        data-testid="export-download"
      >
        Download
      </a>
      <span role="status" className={status?.error ? k.error : `${k.small} ${k.muted}`}>
        {status?.text ?? ''}
      </span>
    </div>
  );
}
