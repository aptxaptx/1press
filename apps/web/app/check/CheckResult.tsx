'use client';

import Link from 'next/link';
import { useId, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Mark, TasteResult } from '@1press/taste';
import { Button, CopyButton, Tag } from '@1press/ui';
import { fixPrompt } from '@1press/tools/check/prompt';
import type { Roast } from '@1press/tools/check/roast';
import { readPartsRaw, subscribeParts, parseParts } from '../tools/_lib/parts';
import type { ShareResult } from './actions';
import { groupBySeverity, markHref, scoreLabel, type TasteChoice } from './_lib/shape';
import s from './check.module.css';

const SEVERITY_TONE = { high: 'danger', medium: 'warning', low: 'neutral' } as const;
const NONE = 'baseline';
const MINE = 'my-system';

function lessonLabel(href: string): string {
  const slug = href.split('/').pop() ?? '';
  const words = slug.replace(/-/g, ' ');
  const name = words ? words[0]!.toUpperCase() + words.slice(1) : 'Learn';
  if (href.startsWith('/glossary/')) return `Glossary: ${name}`;
  if (href === '/learn') return 'Learn the basics';
  return `Lesson: ${name}`;
}

function LessonLink({ mark }: { mark: Mark }) {
  const href = markHref(mark);
  return (
    <Link className={s.lessonLink} href={href}>
      {lessonLabel(href)}
    </Link>
  );
}

/** The first mark per rule, in the order roast() roasts them, so lines line up with lessons. */
function roastedMarks(marks: Mark[]): Mark[] {
  const seen = new Set<string>();
  const out: Mark[] = [];
  for (const m of marks) {
    if (seen.has(m.rule)) continue;
    seen.add(m.rule);
    out.push(m);
    if (out.length >= 6) break;
  }
  return out;
}

/** The member's own system from the tools (localStorage), as plain text for the prompt. */
function useMySystem(): string {
  const raw = useSyncExternalStore(subscribeParts, readPartsRaw, () => null);
  return useMemo(() => {
    const parts = parseParts(raw);
    const lines = Object.entries(parts)
      .filter(([, v]) => v && typeof v === 'object' && 'tokens' in v)
      .map(([tool, v]) => `${tool}: ${JSON.stringify(v!.tokens)}`);
    return lines.join('\n');
  }, [raw]);
}

export function CheckResult({
  result,
  roast,
  tastes,
  meta,
  onShare,
}: {
  result: TasteResult;
  roast: Roast;
  tastes: TasteChoice[];
  /** A line under the score, e.g. what the input was read as. */
  meta?: ReactNode;
  /** Present on /check; absent on a shared result. */
  onShare?: () => Promise<ShareResult>;
}) {
  const [roastMode, setRoastMode] = useState(false);
  const [tasteId, setTasteId] = useState<string>(NONE);
  const [share, setShare] = useState<
    | { state: 'idle' | 'busy' }
    | { state: 'done'; href: string }
    | { state: 'error'; reason: string }
  >({ state: 'idle' });
  const system = useMySystem();
  const ids = useId();
  const groups = useMemo(() => groupBySeverity(result.marks), [result.marks]);
  const roasted = useMemo(() => roastedMarks(result.marks), [result.marks]);

  const prompt = useMemo(() => {
    if (tasteId === MINE && system) return fixPrompt(result, { system });
    const taste = tastes.find((t) => t.id === tasteId);
    return fixPrompt(result, taste ? { taste: { name: taste.name, tokens: taste.tokens } } : {});
  }, [result, tasteId, tastes, system]);

  async function doShare() {
    if (!onShare) return;
    setShare({ state: 'busy' });
    try {
      const res = await onShare();
      setShare(res.ok ? { state: 'done', href: res.href } : { state: 'error', reason: res.reason });
    } catch {
      setShare({ state: 'error', reason: 'Could not share right now. Try again.' });
    }
  }

  const absolute =
    share.state === 'done' && typeof window !== 'undefined'
      ? new URL(share.href, window.location.origin).toString()
      : '';
  const counts = groups.map((g) => `${g.marks.length} ${g.label.toLowerCase()}`).join(', ');

  return (
    <div className={s.result} data-testid="check-result">
      <section className={s.scoreCard} aria-labelledby={`${ids}-score`}>
        <h2 id={`${ids}-score`} className={s.srOnly}>
          Score
        </h2>
        <p className={s.score} data-testid="check-score">
          <span className={s.scoreValue}>{result.score}</span>
          <span className={s.scoreOf}>/100</span>
        </p>
        <div className={s.meter} aria-hidden="true">
          <span style={{ inlineSize: `${result.score}%` }} />
        </div>
        <p className={s.verdict}>{scoreLabel(result.score)}</p>
        <p className={s.help}>
          {result.marks.length
            ? `${result.marks.length} ${result.marks.length === 1 ? 'mark' : 'marks'}: ${counts}.`
            : 'No marks. It follows the standard.'}
        </p>
        {meta ? <p className={s.help}>{meta}</p> : null}

        <div className={s.switchRow}>
          <button
            type="button"
            role="switch"
            aria-checked={roastMode}
            className={s.switch}
            onClick={() => setRoastMode((v) => !v)}
          >
            <span className={s.switchTrack} aria-hidden="true">
              <span className={s.switchThumb} />
            </span>
            Roast mode
          </button>
        </div>

        {onShare ? (
          <div className={s.share}>
            <Button onClick={doShare} disabled={share.state === 'busy' || share.state === 'done'}>
              {share.state === 'busy' ? 'Sharing' : 'Share result'}
            </Button>
            <p className={s.help}>
              Sharing saves the score and marks at a public link. The code is not stored.
            </p>
            {share.state === 'done' ? (
              <div className={s.shareDone} role="status">
                <label className={s.fieldLabel} htmlFor={`${ids}-link`}>
                  Shared link
                </label>
                <input
                  id={`${ids}-link`}
                  className={s.linkInput}
                  readOnly
                  value={absolute}
                  onFocus={(e) => e.currentTarget.select()}
                />
                <div className={s.row}>
                  <CopyButton text={absolute} label="Copy link" />
                  <Link className={s.textLink} href={share.href}>
                    Open shared result
                  </Link>
                </div>
              </div>
            ) : null}
            {share.state === 'error' ? (
              <p className={s.error} role="alert">
                {share.reason}
              </p>
            ) : null}
          </div>
        ) : null}
      </section>

      <div className={s.findings}>
        {roastMode ? (
          <section aria-labelledby={`${ids}-roast`} className={s.roast} data-testid="roast">
            <h2 id={`${ids}-roast`} className={s.roastHead}>
              {roast.headline}
            </h2>
            <ol className={s.roastList}>
              {roast.lines.map((line, i) => {
                const mark = roasted[i];
                const fix = roast.fixes[i];
                return (
                  <li key={i} className={s.roastItem}>
                    <p className={s.roastLine} data-testid="roast-line">
                      {line}
                    </p>
                    {fix ? (
                      <p className={s.fix}>
                        <strong>Fix:</strong> {fix}
                      </p>
                    ) : null}
                    {mark ? <LessonLink mark={mark} /> : null}
                  </li>
                );
              })}
            </ol>
            <p className={s.help}>Roasts are about the design, never the people who made it.</p>
          </section>
        ) : (
          <section aria-labelledby={`${ids}-marks`} className={s.marks} data-testid="marks">
            <h2 id={`${ids}-marks`} className={s.sectionTitle}>
              Marks
            </h2>
            {groups.length === 0 ? (
              <p className={s.help}>Nothing to fix against the baseline rules.</p>
            ) : null}
            {groups.map((g) => (
              <div key={g.id} className={s.group}>
                <h3 className={s.groupTitle}>
                  {g.label} <span className={s.count}>{g.marks.length}</span>
                </h3>
                <ul className={s.markList}>
                  {g.marks.map((m, i) => (
                    <li key={`${m.rule}-${i}`} className={s.mark}>
                      <div className={s.markHead}>
                        <h4 className={s.markTitle}>{m.title}</h4>
                        <Tag tone={SEVERITY_TONE[m.severity]}>{g.label}</Tag>
                      </div>
                      {m.detail ? <p className={s.detail}>{m.detail}</p> : null}
                      {m.evidence?.length ? (
                        <ul className={s.evidence} aria-label="Evidence">
                          {m.evidence.map((e, j) => (
                            <li key={j}>
                              <code>{e}</code>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {m.fix ? (
                        <p className={s.fix}>
                          <strong>Fix:</strong> {m.fix}
                        </p>
                      ) : null}
                      <LessonLink mark={m} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}

        <section aria-labelledby={`${ids}-prompt`} className={s.promptCard}>
          <div className={s.promptHead}>
            <h2 id={`${ids}-prompt`} className={s.sectionTitle}>
              Fix prompt
            </h2>
            <CopyButton text={prompt} label="Copy fix prompt" variant="primary" />
          </div>
          <div className={s.field}>
            <label className={s.fieldLabel} htmlFor={`${ids}-taste`}>
              Follow a taste
            </label>
            <select
              id={`${ids}-taste`}
              className={s.select}
              value={tasteId}
              onChange={(e) => setTasteId(e.target.value)}
            >
              <option value={NONE}>Taste standard only</option>
              {tastes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
              <option value={MINE} disabled={!system}>
                {system ? 'My system' : 'My system (add tool outputs first)'}
              </option>
            </select>
            <p className={s.help}>
              {tasteId === MINE
                ? 'Uses the parts you added from the tools in this browser. '
                : null}
              Paste the prompt into Claude Code, Cursor, v0 or any AI tool. Build your own system
              with the{' '}
              <Link className={s.textLink} href="/tools">
                free tools
              </Link>
              .
            </p>
          </div>
          <pre className={s.prompt} tabIndex={0} aria-label="Fix prompt text">
            {prompt}
          </pre>
        </section>
      </div>
    </div>
  );
}
