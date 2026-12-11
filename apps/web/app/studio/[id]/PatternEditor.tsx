'use client';

import { startTransition, useActionState, useState, type FormEvent } from 'react';
import k from '@/components/community/kit.module.css';
import { saveStudioPattern, type StudioFormState } from '@/lib/community/actions/studio';
import type { StudioPattern } from '@/lib/community/studio';
import s from '../patterns.module.css';

const ROLES = [
  { role: 'canvas', label: 'Canvas' },
  { role: 'surface', label: 'Surface' },
  { role: 'ink', label: 'Ink' },
  { role: 'muted', label: 'Muted' },
  { role: 'accent', label: 'Accent' },
] as const;

function ColorField({ role, label, initial }: { role: string; label: string; initial: string }) {
  const [value, setValue] = useState(initial);
  const valid = /^#[0-9a-f]{6}$/i.test(value);
  return (
    <div className={s.color}>
      <input
        type="color"
        aria-label={`${label} color picker`}
        value={valid ? value : '#000000'}
        onChange={(e) => setValue(e.target.value)}
      />
      <div className={k.field}>
        <label className={k.small} htmlFor={`color_${role}`}>
          {label}
        </label>
        <input
          className={k.input}
          id={`color_${role}`}
          name={`color_${role}`}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          pattern="#[0-9a-fA-F]{6}"
          spellCheck={false}
          style={{ fontFamily: 'var(--font-mono)' }}
        />
      </div>
    </div>
  );
}

export function PatternEditor({
  pattern,
  screenTypes,
}: {
  pattern: StudioPattern;
  screenTypes: { slug: string; name: string }[];
}) {
  const [state, action, pending] = useActionState<StudioFormState, FormData>(saveStudioPattern, {});
  // Submit through a transition so React keeps what the creator typed when validation fails
  // (a plain form action resets uncontrolled fields).
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(e.currentTarget, submitter);
    startTransition(() => action(data));
  };
  const colors = (pattern.tokens.colors ?? {}) as Record<string, string>;
  const palette = pattern.tokens.palette ?? [];
  const why = Array.from(
    { length: 5 },
    (_, i) => pattern.why[i] ?? { title: '', body: '', principle: '' },
  );

  return (
    <div className={s.editor}>
      <aside className={s.preview} aria-label="Screenshot">
        <img
          className={s.shot}
          src={pattern.imageUrl}
          alt={`Screenshot for ${pattern.title}`}
          width={pattern.width}
          height={pattern.height}
        />
        {pattern.pageUrl ? (
          <p className={`${k.small} ${k.muted}`}>
            Source:{' '}
            <a href={pattern.pageUrl} target="_blank" rel="noopener noreferrer">
              {pattern.pageUrl}
            </a>
          </p>
        ) : null}
        {palette.length ? (
          <div className={k.stack} style={{ gap: 'var(--space-2)' }}>
            <span className={k.small}>
              {pattern.tokens.mock
                ? 'Suggested palette (estimated, check it against the screenshot)'
                : 'Palette measured from the screenshot'}
            </span>
            <ul className={s.swatches}>
              {palette.map((p) => (
                <li key={p.hex} className={s.swatch}>
                  <span className={s.chip} style={{ background: p.hex }} aria-hidden="true" />
                  {p.hex}{' '}
                  <span className={k.visuallyHidden}>{Math.round(p.share * 100)} percent</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </aside>

      <form action={action} onSubmit={submit} className={s.form} noValidate>
        <input type="hidden" name="id" value={pattern.id} />
        {state.errors?.length || state.error ? (
          <ul className={s.errors} role="alert">
            {(state.errors ?? [state.error!]).map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        ) : null}

        <fieldset className={s.fieldset}>
          <legend className={s.legend}>Basics</legend>
          <div className={k.field}>
            <label className={k.label} htmlFor="title">
              Title
            </label>
            <input
              className={k.input}
              id="title"
              name="title"
              defaultValue={pattern.title}
              required
              maxLength={120}
            />
          </div>
          <div className={k.field}>
            <label className={k.label} htmlFor="summary">
              One-line summary
            </label>
            <input
              className={k.input}
              id="summary"
              name="summary"
              defaultValue={pattern.summary ?? ''}
              maxLength={300}
            />
          </div>
        </fieldset>

        <fieldset className={s.fieldset}>
          <legend className={s.legend}>Tags</legend>
          <div className={s.two}>
            <div className={k.field}>
              <label className={k.label} htmlFor="screen_type">
                Screen type
              </label>
              <select
                className={k.input}
                id="screen_type"
                name="screen_type"
                defaultValue={pattern.screenType ?? ''}
              >
                <option value="">Choose a type</option>
                {screenTypes.map((t) => (
                  <option key={t.slug} value={t.slug}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className={k.field}>
              <label className={k.label} htmlFor="styles">
                Styles
              </label>
              <input
                className={k.input}
                id="styles"
                name="styles"
                defaultValue={pattern.styles.join(', ')}
                aria-describedby="tags-hint"
              />
            </div>
          </div>
          <div className={k.field}>
            <label className={k.label} htmlFor="ui_elements">
              UI elements
            </label>
            <input
              className={k.input}
              id="ui_elements"
              name="ui_elements"
              defaultValue={pattern.uiElements.join(', ')}
              placeholder="toggle, sidebar, tabs"
              aria-describedby="tags-hint"
            />
            <span id="tags-hint" className={k.hint}>
              Separate with commas.
            </span>
          </div>
        </fieldset>

        <fieldset className={s.fieldset}>
          <legend className={s.legend}>Tokens</legend>
          <div className={s.colors}>
            {ROLES.map((r) => (
              <ColorField
                key={r.role}
                role={r.role}
                label={r.label}
                initial={colors[r.role] ?? ''}
              />
            ))}
          </div>
        </fieldset>

        <fieldset className={s.fieldset}>
          <legend className={s.legend}>Why it works</legend>
          <p className={k.hint}>
            Three to five points. Each names one decision and why it helps, in a sentence. Link a
            principle slug from Learn if one fits.
          </p>
          {why.map((w, i) => (
            <div key={i} className={s.why}>
              <div className={s.whyHead}>
                <div className={k.field}>
                  <label className={k.small} htmlFor={`why_title_${i}`}>
                    Point {i + 1}
                    {i < 3 ? '' : ' (optional)'}
                  </label>
                  <input
                    className={k.input}
                    id={`why_title_${i}`}
                    name={`why_title_${i}`}
                    defaultValue={w.title}
                    maxLength={80}
                    placeholder={i === 0 ? 'One primary action' : ''}
                  />
                </div>
                <div className={k.field}>
                  <label className={k.small} htmlFor={`why_principle_${i}`}>
                    Principle
                  </label>
                  <input
                    className={k.input}
                    id={`why_principle_${i}`}
                    name={`why_principle_${i}`}
                    defaultValue={w.principle ?? ''}
                    maxLength={60}
                    placeholder={i === 0 ? 'visual-hierarchy' : ''}
                  />
                </div>
              </div>
              <label className={k.visuallyHidden} htmlFor={`why_body_${i}`}>
                Point {i + 1} explanation
              </label>
              <textarea
                className={k.input}
                id={`why_body_${i}`}
                name={`why_body_${i}`}
                defaultValue={w.body}
                maxLength={400}
                rows={2}
                style={{ minHeight: 72 }}
              />
            </div>
          ))}
        </fieldset>

        <fieldset className={s.fieldset}>
          <legend className={s.legend}>Prompt</legend>
          <div className={k.field}>
            <label className={k.label} htmlFor="prompt">
              The prompt builders copy
            </label>
            <textarea
              className={k.input}
              id="prompt"
              name="prompt"
              defaultValue={pattern.prompt}
              rows={8}
              maxLength={6000}
              aria-describedby="prompt-hint"
            />
            <span id="prompt-hint" className={k.hint}>
              Describe the layout, hierarchy and tokens so an AI can rebuild the idea, not copy the
              brand.
            </span>
          </div>
        </fieldset>

        <div className={s.actions}>
          <button
            className={k.button}
            type="submit"
            name="intent"
            value="submit"
            disabled={pending}
          >
            Submit for review
          </button>
          <button
            className={k.buttonSecondary}
            type="submit"
            name="intent"
            value="draft"
            disabled={pending}
          >
            Save draft
          </button>
          <span role="status" className={`${k.small} ${k.muted}`}>
            {pending ? 'Saving…' : (state.ok ?? '')}
          </span>
        </div>
      </form>
    </div>
  );
}
