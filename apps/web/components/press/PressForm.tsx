'use client';
/**
 * The Press my app form: a link or a screenshot, a taste, one Press button. Posts to /api/press
 * and then shows live progress with the roller until the result is ready. Works without
 * JavaScript too: the form posts straight to the route handler.
 */
import { useRouter } from 'next/navigation';
import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import type { PressStatus } from '@1press/taste/press/types';
import { track } from '@/lib/community/analytics';
import { PressProgress } from './PressProgress';
import { Roller } from './Roller';
import styles from './PressForm.module.css';

export interface TasteOption {
  id: string;
  label: string;
  summary: string;
  swatches: string[];
  group: 'builtin' | 'surprise' | 'system';
}

interface Props {
  tastes: TasteOption[];
  initialTaste: string;
  initialUrl: string;
  initialError: string | null;
  limitMessage: string | null;
  limitReason: 'signup' | 'tomorrow' | null;
  remaining: number;
  limit: number;
  isMember: boolean;
}

type Phase =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'running'; id: string }
  | { kind: 'opening'; id: string };

export function PressForm(props: Props) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [error, setError] = useState<{ field: string; message: string } | null>(
    props.initialError ? { field: 'url', message: props.initialError } : null,
  );
  const [limit, setLimit] = useState<{ message: string; reason: string } | null>(
    props.limitMessage
      ? { message: props.limitMessage, reason: props.limitReason ?? 'signup' }
      : null,
  );
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [remaining, setRemaining] = useState(props.remaining);
  const [status, setStatus] = useState<PressStatus>('queued');
  const fileInput = useRef<HTMLInputElement>(null);
  const urlInput = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const working = phase.kind === 'sending' || phase.kind === 'running' || phase.kind === 'opening';

  function chooseFile(f: File | null) {
    setFile(f);
    setError(null);
    if (fileInput.current && f) {
      const dt = new DataTransfer();
      dt.items.add(f);
      fileInput.current.files = dt.files;
    }
    if (!f && fileInput.current) fileInput.current.value = '';
  }

  function onDrop(e: DragEvent<HTMLElement>) {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) chooseFile(f);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = new FormData(e.currentTarget);
    if (!file) data.delete('file');
    else data.set('file', file);
    if (!file && !String(data.get('url') ?? '').trim()) {
      setError({ field: 'url', message: 'Paste a link to your app, or drop a screenshot.' });
      urlInput.current?.focus();
      return;
    }
    setPhase({ kind: 'sending' });
    try {
      const res = await fetch('/api/press', {
        method: 'POST',
        body: data,
        headers: { Accept: 'application/json' },
      });
      const body = await res.json();
      if (res.status === 429) {
        setLimit({ message: body.message, reason: body.reason });
        setPhase({ kind: 'idle' });
        return;
      }
      if (!res.ok) {
        setError({ field: body.field ?? 'url', message: body.message ?? 'That did not work.' });
        setPhase({ kind: 'idle' });
        if (body.field !== 'file') urlInput.current?.focus();
        return;
      }
      track('press', {
        taste: String(data.get('taste') ?? 'surprise'),
        cached: body.status === 'done',
      });
      if (typeof body.remaining === 'number') setRemaining(Math.max(0, body.remaining));
      if (body.status === 'done') {
        setPhase({ kind: 'opening', id: body.id });
        router.push(`/r/${body.id}`);
      } else setPhase({ kind: 'running', id: body.id });
    } catch {
      setError({ field: 'url', message: 'We could not reach 1press. Check your connection.' });
      setPhase({ kind: 'idle' });
    }
  }

  const retryHref = `/press`;

  return (
    <div className={styles.layout} data-working={working || undefined}>
      <div className={styles.main}>
        {phase.kind === 'running' || phase.kind === 'opening' ? (
          <section className={styles.progress} aria-label="Press progress">
            <PressProgress
              id={phase.id}
              initialStatus={phase.kind === 'opening' ? 'done' : 'queued'}
              retryHref={retryHref}
              onStatus={setStatus}
              onDone={(id) => {
                setPhase({ kind: 'opening', id });
                router.push(`/r/${id}`);
              }}
            />
          </section>
        ) : limit ? (
          <section className={styles.limit} aria-labelledby="limit-title">
            <h2 id="limit-title" className={styles.limitTitle}>
              {limit.message}
            </h2>
            {limit.reason === 'signup' ? (
              <>
                <p className={styles.muted}>
                  A free account also saves every press and keeps your taste in your AI tools.
                </p>
                <a className={styles.primary} href="/signin?next=/press">
                  Sign up free
                </a>
              </>
            ) : (
              <p className={styles.muted}>Your presses reset at midnight UTC.</p>
            )}
          </section>
        ) : (
          <form
            ref={formRef}
            className={styles.form}
            action="/api/press"
            method="post"
            encType="multipart/form-data"
            onSubmit={onSubmit}
            noValidate
          >
            <div className={styles.field}>
              <label htmlFor="press-url" className={styles.label}>
                Your app
              </label>
              <input
                ref={urlInput}
                id="press-url"
                name="url"
                type="url"
                inputMode="url"
                autoComplete="url"
                spellCheck={false}
                placeholder="https://your-app.com"
                defaultValue={props.initialUrl}
                className={styles.url}
                disabled={!!file}
                aria-invalid={error?.field === 'url' || undefined}
                aria-describedby={error?.field === 'url' ? 'press-error' : undefined}
              />
              <div
                className={styles.drop}
                data-dragging={dragging || undefined}
                data-has-file={file ? true : undefined}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
              >
                {file ? (
                  <p className={styles.fileRow}>
                    <span>
                      Using <strong>{file.name}</strong>
                    </span>
                    <button
                      type="button"
                      className={styles.textButton}
                      onClick={() => chooseFile(null)}
                    >
                      Remove
                    </button>
                  </p>
                ) : (
                  <label htmlFor="press-file" className={styles.dropLabel}>
                    <span>
                      Or drop a screenshot here, or{' '}
                      <span className={styles.link}>choose a file</span>
                    </span>
                    <span className={styles.hint}>PNG, JPEG or WebP, up to 8 MB</span>
                  </label>
                )}
                <input
                  ref={fileInput}
                  id="press-file"
                  name="file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className={styles.fileInput}
                  onChange={(e) => chooseFile(e.currentTarget.files?.[0] ?? null)}
                  aria-invalid={error?.field === 'file' || undefined}
                  aria-describedby={error?.field === 'file' ? 'press-error' : undefined}
                />
              </div>
              {error && error.field !== 'taste' ? (
                <p id="press-error" className={styles.error} role="alert">
                  {error.message}
                </p>
              ) : null}
            </div>

            <fieldset className={styles.tastes}>
              <legend className={styles.label}>Taste</legend>
              <div className={styles.tasteGrid}>
                {props.tastes.map((t) => (
                  <label key={t.id} className={styles.taste} data-group={t.group}>
                    <input
                      type="radio"
                      name="taste"
                      value={t.id}
                      defaultChecked={t.id === props.initialTaste}
                      className={styles.radio}
                    />
                    <span className={styles.swatches} aria-hidden="true">
                      {t.swatches.map((c, i) => (
                        <span key={i} style={{ background: c }} />
                      ))}
                    </span>
                    <span className={styles.tasteName}>{t.label}</span>
                    <span className={styles.tasteSummary}>{t.summary}</span>
                  </label>
                ))}
              </div>
              {error?.field === 'taste' ? (
                <p className={styles.error} role="alert">
                  {error.message}
                </p>
              ) : null}
            </fieldset>

            {props.isMember ? (
              <label className={styles.check}>
                <input type="checkbox" name="private" />
                <span>Only I can see the result</span>
              </label>
            ) : null}

            <div className={styles.actions}>
              <button type="submit" className={styles.primary} disabled={working}>
                {phase.kind === 'sending' ? 'Pressing' : 'Press'}
              </button>
              <p className={styles.quiet}>
                {remaining} of {props.limit} free presses left today
              </p>
            </div>
          </form>
        )}
      </div>
      <div className={styles.stage}>
        <Roller
          working={working && status !== 'failed'}
          label={working ? 'The press roller reprinting your page' : undefined}
        />
      </div>
    </div>
  );
}
