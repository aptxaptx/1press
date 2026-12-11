'use client';

import { useRef, useState, useTransition, type FormEvent } from 'react';
import type { TasteResult } from '@1press/taste';
import { Button, Tabs } from '@1press/ui';
import { roast as makeRoast, type Roast } from '@1press/tools/check/roast';
import { checkCode } from '@1press/tools/check/score';
import { checkUrl, shareCheck, type ShareInput } from './actions';
import { CheckResult } from './CheckResult';
import { seedOf, type TasteChoice } from './_lib/shape';
import s from './check.module.css';

type Mode = 'paste' | 'upload' | 'url';

const ACCEPT = '.css,.html,.htm,.jsx,.tsx,.vue,.svelte';
const MAX_FILE_BYTES = 500_000;

const KIND_LABEL: Record<string, string> = {
  css: 'Read as CSS',
  html: 'Read as HTML',
  jsx: 'Read as JSX',
  text: 'Read as plain text',
};

const EXAMPLE = `<section class="hero">
  <span class="eyebrow">INTRODUCING</span>
  <h1 style="font-size: 64px; font-weight: 900; background: linear-gradient(90deg, #6366f1, #a855f7); -webkit-background-clip: text; color: transparent">
    Supercharge your workflow
  </h1>
  <p style="font-size: 19px; color: #a1a1aa">Unleash the next-generation platform that revolutionizes everything.</p>
  <button style="padding: 6px 10px; font-size: 13px; outline: none; box-shadow: 0 0 40px #a855f7">Get started</button>
  <button style="padding: 6px 10px; font-size: 15px; border-radius: 999px">Learn more</button>
</section>`;

interface Checked {
  input: ShareInput;
  result: TasteResult;
  roast: Roast;
  meta: string;
  /** Changes on every check so share state resets. */
  run: number;
}

export function Checker({ tastes }: { tastes: TasteChoice[] }) {
  const [mode, setMode] = useState<Mode>('paste');
  const [code, setCode] = useState('');
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [checked, setChecked] = useState<Checked | null>(null);
  const [pending, startTransition] = useTransition();
  const resultRef = useRef<HTMLDivElement>(null);

  function show(next: Omit<Checked, 'run'>) {
    setError('');
    setChecked((prev) => ({ ...next, run: (prev?.run ?? 0) + 1 }));
    window.requestAnimationFrame(() => resultRef.current?.focus());
  }

  function runCode(text: string, filename?: string) {
    if (!text.trim()) {
      setError(mode === 'upload' ? 'Choose a file first.' : 'Paste some code first.');
      return;
    }
    const { result, facts } = checkCode(text, filename);
    const meta = [
      KIND_LABEL[facts.kind] ?? 'Checked',
      facts.truncated ? 'only the first 200,000 characters were checked' : '',
    ]
      .filter(Boolean)
      .join('; ');
    show({
      input: { mode: 'code', code: text, filename },
      result,
      roast: makeRoast(result, seedOf(text)),
      meta: `${meta}.`,
    });
  }

  function runUrl() {
    if (!url.trim()) {
      setError('Enter a URL first.');
      return;
    }
    startTransition(async () => {
      const res = await checkUrl(url);
      if (!res.ok) {
        setError(res.reason);
        return;
      }
      const meta = `Checked the HTML and stylesheets of ${res.url}${res.truncated ? ', first 200,000 characters' : ''}.`;
      show({
        input: { mode: 'url', url: res.url },
        result: res.result,
        roast: makeRoast(res.result, seedOf(res.url)),
        meta,
      });
    });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (mode === 'paste') runCode(code);
    else if (mode === 'upload') runCode(file?.text ?? '', file?.name);
    else runUrl();
  }

  async function onFile(f: File | undefined) {
    setError('');
    if (!f) return;
    if (!/\.(css|html?|jsx|tsx|vue|svelte)$/i.test(f.name)) {
      setError('Choose a .css, .html, .jsx, .tsx, .vue or .svelte file.');
      return;
    }
    if (f.size > MAX_FILE_BYTES) {
      setError('That file is larger than 500 KB.');
      return;
    }
    const text = await f.text();
    setFile({ name: f.name, text });
    runCode(text, f.name);
  }

  const tabs = [
    {
      value: 'paste',
      label: 'Paste code',
      content: (
        <div className={s.field}>
          <label className={s.fieldLabel} htmlFor="check-code">
            Code to check
          </label>
          <textarea
            id="check-code"
            className={s.textarea}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Paste CSS, HTML, JSX, TSX, Vue or Svelte"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            rows={14}
          />
          <div className={s.row}>
            <Button size="sm" variant="ghost" onClick={() => setCode(EXAMPLE)}>
              Use an example
            </Button>
            {code ? (
              <Button size="sm" variant="ghost" onClick={() => setCode('')}>
                Clear
              </Button>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      value: 'upload',
      label: 'Upload a file',
      content: (
        <div className={s.field}>
          <label className={s.fieldLabel} htmlFor="check-file">
            File to check
          </label>
          <input
            id="check-file"
            className={s.file}
            type="file"
            accept={ACCEPT}
            onChange={(e) => void onFile(e.currentTarget.files?.[0])}
          />
          <p className={s.help}>
            {file ? `${file.name}, ${Math.max(1, Math.round(file.text.length / 1024))} KB. ` : null}
            .css, .html, .jsx, .tsx, .vue or .svelte up to 500 KB. The file is read in your browser.
          </p>
        </div>
      ),
    },
    {
      value: 'url',
      label: 'Check a URL',
      content: (
        <div className={s.field}>
          <label className={s.fieldLabel} htmlFor="check-url">
            Page URL
          </label>
          <input
            id="check-url"
            className={s.textInput}
            type="url"
            inputMode="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com/pricing"
            autoComplete="url"
          />
          <p className={s.help}>
            Public pages only. We read the HTML and its stylesheets, not a rendered screenshot.
          </p>
        </div>
      ),
    },
  ];

  return (
    <div className={s.checker}>
      <form className={s.inputCard} onSubmit={onSubmit} aria-label="Taste checker" noValidate>
        <Tabs
          label="Input"
          tabs={tabs}
          value={mode}
          onValueChange={(v) => {
            setMode(v as Mode);
            setError('');
          }}
        />
        <div className={s.actions}>
          <Button type="submit" variant={checked ? 'secondary' : 'primary'} disabled={pending}>
            {pending ? 'Checking' : 'Check'}
          </Button>
          <p className={s.privacy}>
            {mode === 'url'
              ? 'The page is fetched once to score it and is not stored.'
              : 'Your code is checked in your browser and is not stored. Only a shared result is saved, without the code.'}
          </p>
        </div>
        {error ? (
          <p className={s.error} role="alert">
            {error}
          </p>
        ) : null}
      </form>

      <div
        ref={resultRef}
        tabIndex={-1}
        className={s.resultWrap}
        role={checked ? 'region' : undefined}
        aria-label={checked ? `Result: ${checked.result.score} out of 100` : undefined}
      >
        {checked ? (
          <CheckResult
            key={checked.run}
            result={checked.result}
            roast={checked.roast}
            tastes={tastes}
            meta={checked.meta}
            onShare={() => shareCheck(checked.input)}
          />
        ) : null}
      </div>
    </div>
  );
}
