'use client';

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { pullSystem } from '@/lib/community/actions/systems';
import k from '@/components/community/kit.module.css';

type Ctx = {
  count: number;
  pending: boolean;
  message: string | null;
  error: string | null;
  pull: () => Promise<void>;
};
const PullCtx = createContext<Ctx | null>(null);

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

/**
 * Shared pull state for one system page: copying the master prompt is a pull of the current
 * version. The count goes up at once and rolls back if logging fails.
 */
export function PullProvider({
  systemId,
  versionId,
  prompt,
  initial,
  children,
}: {
  systemId: string;
  versionId: string;
  prompt: string;
  initial: number;
  children: ReactNode;
}) {
  const [count, setCount] = useState(initial);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pull = useCallback(async () => {
    setPending(true);
    setError(null);
    setMessage(null);
    setCount((c) => c + 1);
    const copied = await copyText(prompt);
    const res = await pullSystem(systemId, versionId, 'copy');
    if (res.ok) {
      setMessage(
        copied
          ? 'Master prompt copied. Paste it into your AI tool.'
          : 'Pull logged. Select the prompt below to copy it.',
      );
    } else {
      setCount((c) => c - 1);
      setError(res.error);
    }
    setPending(false);
  }, [prompt, systemId, versionId]);

  return (
    <PullCtx.Provider value={{ count, pending, message, error, pull }}>{children}</PullCtx.Provider>
  );
}

function usePull(): Ctx {
  const ctx = useContext(PullCtx);
  if (!ctx) throw new Error('PullProvider missing');
  return ctx;
}

export function PullButton({
  label = 'Pull this system',
  quiet = false,
}: {
  label?: string;
  quiet?: boolean;
}) {
  const { pull, pending } = usePull();
  return (
    <button
      type="button"
      className={quiet ? k.buttonSecondary : k.button}
      onClick={() => void pull()}
      disabled={pending}
      data-testid={quiet ? 'pull-quiet' : 'pull'}
    >
      {label}
    </button>
  );
}

export function PullCount() {
  const { count } = usePull();
  return <span data-testid="pull-count">{count.toLocaleString('en-US')}</span>;
}

export function PullStatus() {
  const { message, error } = usePull();
  return (
    <p role="status" className={error ? k.error : `${k.small} ${k.muted}`}>
      {error ?? message ?? ''}
    </p>
  );
}
