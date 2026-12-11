'use client';
/** The one Copy prompt on a press result. Copying logs a pull; the UI does not wait for it. */
import { useCopy } from './useCopy';
import styles from './CopyPrompt.module.css';

export function CopyPrompt({ pressId, prompt }: { pressId: string; prompt: string }) {
  const { copied, copy } = useCopy();
  return (
    <div className={styles.wrap}>
      <button
        type="button"
        className={styles.primary}
        onClick={() => {
          void copy(prompt);
          void fetch(`/api/press/${pressId}/pull`, { method: 'POST', keepalive: true }).catch(
            () => undefined,
          );
        }}
      >
        {copied ? 'Copied' : 'Copy prompt'}
      </button>
      <p className={styles.toast} role="status" aria-live="polite" data-show={copied || undefined}>
        {copied ? 'Copied. Paste it into Claude Code, Cursor or any AI tool.' : ''}
      </p>
    </div>
  );
}

export function CopyText({ text, label }: { text: string; label: string }) {
  const { copied, copy } = useCopy();
  return (
    <button
      type="button"
      className={styles.secondary}
      onClick={() => void copy(text)}
      aria-label={copied ? 'Copied' : label}
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}
