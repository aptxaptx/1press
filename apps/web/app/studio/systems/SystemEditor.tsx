'use client';

import { useMemo, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { previewVars, type PreviewVars } from '@1press/community/preview';
import { SystemPreview } from '@/components/community/systems/SystemPreview';
import { ModeToggle } from '@/components/community/systems/ModeToggle';
import k from '@/components/community/kit.module.css';
import {
  createSystem,
  publishSystem,
  saveSystemDraft,
  type EditorPayload,
  type EditorResult,
} from '@/lib/community/actions/systems';
import { FONT_ALIASES } from '@/lib/community/fontAliases';
import {
  FORM_SECTIONS,
  errorsFor,
  fromForm,
  rowId,
  type Row,
  type SystemForm,
} from '@/lib/community/systemForm';
import s from './editor.module.css';

type SectionId = (typeof FORM_SECTIONS)[number]['id'];

const HEX6 = /^#[0-9a-f]{6}$/i;

function Section({
  id,
  title,
  hint,
  errors,
  children,
}: {
  id: SectionId;
  title: string;
  hint?: string;
  errors: string[];
  children: ReactNode;
}) {
  return (
    <section id={`sec-${id}`} className={s.section} aria-labelledby={`h-${id}`}>
      <div className={s.sectionHead}>
        <h2 id={`h-${id}`} className={s.h2}>
          {title}
        </h2>
        {errors.length ? (
          <span className={s.badBadge}>
            {errors.length} {errors.length === 1 ? 'issue' : 'issues'}
          </span>
        ) : null}
      </div>
      {hint ? <p className={k.hint}>{hint}</p> : null}
      {children}
      {errors.length ? (
        <ul className={s.errors}>
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** Rows of name + one value (spacing, radius, shadow, motion). */
function KeyRows({
  label,
  rows,
  onChange,
  type = 'number',
  unit,
  placeholder,
}: {
  label: string;
  rows: Row<string>[];
  onChange: (rows: Row<string>[]) => void;
  type?: 'number' | 'text';
  unit?: string;
  placeholder?: string;
}) {
  const set = (id: string, patch: Partial<Row<string>>) =>
    onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <div className={s.rows}>
      {rows.map((r) => (
        <div key={r.id} className={type === 'text' ? s.rowWide : s.row}>
          <input
            className={k.input}
            aria-label={`${label} name`}
            value={r.key}
            onChange={(e) => set(r.id, { key: e.target.value })}
          />
          <span className={s.valueWrap}>
            <input
              className={k.input}
              aria-label={`${label} ${r.key || 'value'}`}
              type={type}
              inputMode={type === 'number' ? 'decimal' : undefined}
              value={r.value}
              placeholder={placeholder}
              onChange={(e) => set(r.id, { value: e.target.value })}
            />
            {unit ? <span className={s.unit}>{unit}</span> : null}
          </span>
          <button
            type="button"
            className={k.buttonGhost}
            aria-label={`Remove ${label} ${r.key}`}
            onClick={() => onChange(rows.filter((x) => x.id !== r.id))}
          >
            Remove
          </button>
        </div>
      ))}
      <button
        type="button"
        className={`${k.buttonSecondary} ${s.add}`}
        onClick={() => onChange([...rows, { id: rowId(), key: '', value: '' }])}
      >
        Add {label}
      </button>
    </div>
  );
}

export function SystemEditor({
  initial,
  systemId,
  slug,
  status,
  visibility,
  version,
}: {
  initial: SystemForm;
  systemId: string | null;
  slug: string | null;
  status: string | null;
  visibility: string | null;
  version: number | null;
}) {
  const router = useRouter();
  const [form, setForm] = useState<SystemForm>(initial);
  const [mode, setMode] = useState<'light' | 'dark'>('light');
  const [result, setResult] = useState<EditorResult | null>(null);
  const [pending, start] = useTransition();
  const [dirty, setDirty] = useState(false);

  const { draft, errors } = useMemo(() => fromForm(form), [form]);
  const vars = useMemo<PreviewVars | null>(() => {
    try {
      return previewVars(draft.tokens, mode, FONT_ALIASES);
    } catch {
      return null;
    }
  }, [draft.tokens, mode]);

  const update = (patch: Partial<SystemForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setDirty(true);
    setResult(null);
  };

  const payload = (): EditorPayload => ({ name: form.name, description: form.description, draft });

  const run = (kind: 'save' | 'publish') =>
    start(async () => {
      let id = systemId;
      if (!id) {
        const created = await createSystem(payload());
        if (!created.ok || !created.id) {
          setResult(created);
          return;
        }
        id = created.id;
        if (kind === 'save') {
          router.replace(`/studio/systems/edit/${id}?created=1`);
          return;
        }
      }
      const res =
        kind === 'save' ? await saveSystemDraft(id, payload()) : await publishSystem(id, payload());
      setResult(res);
      if (res.ok) {
        setDirty(false);
        if (!systemId) router.replace(`/studio/systems/edit/${id}?published=1`);
        else router.refresh();
      }
    });

  const sectionErrors = (id: SectionId) => errorsFor(id, errors);
  const fontKeys = form.fonts.map((f) => f.key.trim()).filter(Boolean);

  return (
    <div className={s.layout}>
      <div className={s.form}>
        <nav aria-label="Editor sections" className={s.toc}>
          {FORM_SECTIONS.map((sec) => {
            const n = sectionErrors(sec.id).length;
            return (
              <a key={sec.id} href={`#sec-${sec.id}`} className={s.tocLink}>
                {sec.label}
                {n ? <span className={s.tocBad}> ({n})</span> : null}
              </a>
            );
          })}
        </nav>

        <Section id="details" title="Details" errors={sectionErrors('details')}>
          <label className={k.field}>
            <span className={k.label}>Name</span>
            <input
              className={k.input}
              value={form.name}
              maxLength={80}
              onChange={(e) => update({ name: e.target.value })}
            />
          </label>
          <label className={k.field}>
            <span className={k.label}>Description</span>
            <span className={k.hint}>One line: the feel and who it is for.</span>
            <input
              className={k.input}
              value={form.description}
              maxLength={300}
              onChange={(e) => update({ description: e.target.value })}
            />
          </label>
        </Section>

        <Section
          id="colors"
          title="Colors"
          hint="Every system defines the same ten roles in light and dark. Hex values only."
          errors={sectionErrors('colors')}
        >
          <div className={s.colorHead} aria-hidden="true">
            <span>Role</span>
            <span>Light</span>
            <span>Dark</span>
          </div>
          <div className={s.rows}>
            {form.colors.map((c) => (
              <div key={c.id} className={s.colorRow}>
                <input
                  className={k.input}
                  aria-label="Color role"
                  value={c.key}
                  onChange={(e) =>
                    update({
                      colors: form.colors.map((x) =>
                        x.id === c.id ? { ...x, key: e.target.value } : x,
                      ),
                    })
                  }
                />
                {(['light', 'dark'] as const).map((m) => (
                  <span key={m} className={s.colorField}>
                    <input
                      type="color"
                      className={s.picker}
                      aria-label={`${c.key} ${m} picker`}
                      value={HEX6.test(c[m]) ? c[m] : '#000000'}
                      onChange={(e) =>
                        update({
                          colors: form.colors.map((x) =>
                            x.id === c.id ? { ...x, [m]: e.target.value } : x,
                          ),
                        })
                      }
                    />
                    <input
                      className={`${k.input} ${s.hex}`}
                      aria-label={`${c.key} ${m}`}
                      value={c[m]}
                      spellCheck={false}
                      onChange={(e) =>
                        update({
                          colors: form.colors.map((x) =>
                            x.id === c.id ? { ...x, [m]: e.target.value } : x,
                          ),
                        })
                      }
                    />
                  </span>
                ))}
              </div>
            ))}
          </div>
          <button
            type="button"
            className={`${k.buttonSecondary} ${s.add}`}
            onClick={() =>
              update({ colors: [...form.colors, { id: rowId(), key: '', light: '', dark: '' }] })
            }
          >
            Add color role
          </button>
        </Section>

        <Section
          id="type"
          title="Type"
          hint="Fonts need a heading and a body role. Stacks list the brand face first."
          errors={sectionErrors('type')}
        >
          <div className={s.rows}>
            {form.fonts.map((f) => (
              <div key={f.id} className={s.fontRow}>
                <input
                  className={k.input}
                  aria-label="Font role"
                  value={f.key}
                  onChange={(e) =>
                    update({
                      fonts: form.fonts.map((x) =>
                        x.id === f.id ? { ...x, key: e.target.value } : x,
                      ),
                    })
                  }
                />
                <input
                  className={k.input}
                  aria-label={`${f.key} font stack`}
                  value={f.value.stack}
                  placeholder="Fraunces, Georgia, serif"
                  onChange={(e) =>
                    update({
                      fonts: form.fonts.map((x) =>
                        x.id === f.id ? { ...x, value: { ...x.value, stack: e.target.value } } : x,
                      ),
                    })
                  }
                />
                <input
                  className={k.input}
                  aria-label={`${f.key} font weight`}
                  type="number"
                  step={100}
                  min={100}
                  max={900}
                  value={f.value.weight}
                  onChange={(e) =>
                    update({
                      fonts: form.fonts.map((x) =>
                        x.id === f.id ? { ...x, value: { ...x.value, weight: e.target.value } } : x,
                      ),
                    })
                  }
                />
                <button
                  type="button"
                  className={k.buttonGhost}
                  aria-label={`Remove font ${f.key}`}
                  onClick={() => update({ fonts: form.fonts.filter((x) => x.id !== f.id) })}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            className={`${k.buttonSecondary} ${s.add}`}
            onClick={() =>
              update({
                fonts: [
                  ...form.fonts,
                  { id: rowId(), key: '', value: { stack: '', weight: '400' } },
                ],
              })
            }
          >
            Add font
          </button>

          <h3 className={s.h3}>Scale</h3>
          <div className={s.scaleHead} aria-hidden="true">
            <span>Step</span>
            <span>Size px</span>
            <span>Line height</span>
            <span>Weight</span>
            <span>Font</span>
          </div>
          <div className={s.rows}>
            {form.scale.map((st) => {
              const set = (patch: Partial<typeof st.value>) =>
                update({
                  scale: form.scale.map((x) =>
                    x.id === st.id ? { ...x, value: { ...x.value, ...patch } } : x,
                  ),
                });
              return (
                <div key={st.id} className={s.scaleRow}>
                  <input
                    className={k.input}
                    aria-label="Type step name"
                    value={st.key}
                    onChange={(e) =>
                      update({
                        scale: form.scale.map((x) =>
                          x.id === st.id ? { ...x, key: e.target.value } : x,
                        ),
                      })
                    }
                  />
                  <input
                    className={k.input}
                    aria-label={`${st.key} size`}
                    type="number"
                    value={st.value.size}
                    onChange={(e) => set({ size: e.target.value })}
                  />
                  <input
                    className={k.input}
                    aria-label={`${st.key} line height`}
                    type="number"
                    step={0.05}
                    value={st.value.lineHeight}
                    onChange={(e) => set({ lineHeight: e.target.value })}
                  />
                  <input
                    className={k.input}
                    aria-label={`${st.key} weight`}
                    type="number"
                    step={100}
                    value={st.value.weight}
                    onChange={(e) => set({ weight: e.target.value })}
                  />
                  <select
                    className={k.input}
                    aria-label={`${st.key} font`}
                    value={st.value.font}
                    onChange={(e) => set({ font: e.target.value })}
                  >
                    {Array.from(new Set(['body', ...fontKeys, st.value.font])).map((fk) => (
                      <option key={fk} value={fk}>
                        {fk}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className={k.buttonGhost}
                    aria-label={`Remove type step ${st.key}`}
                    onClick={() => update({ scale: form.scale.filter((x) => x.id !== st.id) })}
                  >
                    Remove
                  </button>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            className={`${k.buttonSecondary} ${s.add}`}
            onClick={() =>
              update({
                scale: [
                  ...form.scale,
                  {
                    id: rowId(),
                    key: '',
                    value: { size: '16', lineHeight: '1.5', weight: '400', font: 'body' },
                  },
                ],
              })
            }
          >
            Add type step
          </button>
        </Section>

        <Section
          id="space"
          title="Spacing and radius"
          hint="Use 9999 for pill radius."
          errors={sectionErrors('space')}
        >
          <label className={k.field}>
            <span className={k.label}>Grid</span>
            <select
              className={`${k.input} ${s.short}`}
              value={form.spacingBase}
              onChange={(e) => update({ spacingBase: e.target.value })}
            >
              <option value="4">4px</option>
              <option value="8">8px</option>
            </select>
          </label>
          <h3 className={s.h3}>Spacing scale</h3>
          <KeyRows
            label="spacing"
            unit="px"
            rows={form.spacing}
            onChange={(spacing) => update({ spacing })}
          />
          <h3 className={s.h3}>Radius</h3>
          <KeyRows
            label="radius"
            unit="px"
            rows={form.radius}
            onChange={(radius) => update({ radius })}
          />
        </Section>

        <Section id="effects" title="Shadow and motion" errors={sectionErrors('effects')}>
          <h3 className={s.h3}>Shadows</h3>
          <KeyRows
            label="shadow"
            type="text"
            placeholder="0 4px 16px rgba(0, 0, 0, 0.08)"
            rows={form.shadow}
            onChange={(shadow) => update({ shadow })}
          />
          <h3 className={s.h3}>Durations</h3>
          <KeyRows
            label="duration"
            unit="ms"
            rows={form.durations}
            onChange={(durations) => update({ durations })}
          />
          <h3 className={s.h3}>Easings</h3>
          <KeyRows
            label="easing"
            type="text"
            placeholder="ease-out or cubic-bezier(0.2, 0.7, 0.2, 1)"
            rows={form.easings}
            onChange={(easings) => update({ easings })}
          />
        </Section>

        <Section
          id="components"
          title="Components"
          hint="What each component looks like and when to use it. Variants are comma separated."
          errors={sectionErrors('components')}
        >
          <div className={s.rows}>
            {form.components.map((c) => {
              const set = (patch: Partial<typeof c>) =>
                update({
                  components: form.components.map((x) => (x.id === c.id ? { ...x, ...patch } : x)),
                });
              return (
                <div key={c.id} className={s.componentRow}>
                  <input
                    className={k.input}
                    aria-label="Component name"
                    value={c.name}
                    onChange={(e) => set({ name: e.target.value })}
                  />
                  <input
                    className={k.input}
                    aria-label={`${c.name} description`}
                    value={c.description}
                    onChange={(e) => set({ description: e.target.value })}
                  />
                  <input
                    className={k.input}
                    aria-label={`${c.name} variants`}
                    placeholder="Variants"
                    value={c.variants}
                    onChange={(e) => set({ variants: e.target.value })}
                  />
                  <button
                    type="button"
                    className={k.buttonGhost}
                    aria-label={`Remove component ${c.name}`}
                    onClick={() =>
                      update({ components: form.components.filter((x) => x.id !== c.id) })
                    }
                  >
                    Remove
                  </button>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            className={`${k.buttonSecondary} ${s.add}`}
            onClick={() =>
              update({
                components: [
                  ...form.components,
                  { id: rowId(), name: '', description: '', variants: '' },
                ],
              })
            }
          >
            Add component
          </button>
        </Section>

        <Section
          id="rules"
          title="Rules"
          hint="One line each. Builders and AI tools follow these."
          errors={sectionErrors('rules')}
        >
          <ol className={s.ruleList}>
            {form.rules.map((r, i) => (
              <li key={r.id} className={s.ruleRow}>
                <input
                  className={k.input}
                  aria-label={`Rule ${i + 1}`}
                  value={r.text}
                  onChange={(e) =>
                    update({
                      rules: form.rules.map((x) =>
                        x.id === r.id ? { ...x, text: e.target.value } : x,
                      ),
                    })
                  }
                />
                <button
                  type="button"
                  className={k.buttonGhost}
                  aria-label={`Remove rule ${i + 1}`}
                  onClick={() => update({ rules: form.rules.filter((x) => x.id !== r.id) })}
                >
                  Remove
                </button>
              </li>
            ))}
          </ol>
          <button
            type="button"
            className={`${k.buttonSecondary} ${s.add}`}
            onClick={() => update({ rules: [...form.rules, { id: rowId(), text: '' }] })}
          >
            Add rule
          </button>
        </Section>

        <Section
          id="prompt"
          title="Master prompt"
          hint="The one prompt a builder pastes into their AI tool. Name the fonts, colors and spacing."
          errors={sectionErrors('prompt')}
        >
          <textarea
            className={`${k.input} ${s.promptArea}`}
            aria-label="Master prompt"
            value={form.prompt}
            onChange={(e) => update({ prompt: e.target.value })}
          />
        </Section>
      </div>

      <aside className={s.side} aria-label="Preview and publish">
        <div className={s.sideInner}>
          <div className={s.status}>
            <p className={s.statusLine}>
              {version ? `Version ${version} is live` : 'Not published yet'}
              {status && status !== 'published' ? ` · ${status}` : ''}
              {visibility === 'private' ? ' · private' : ''}
            </p>
            <p
              className={errors.length ? s.bad : s.good}
              data-testid="validation"
              aria-live="polite"
            >
              {errors.length
                ? `${errors.length} ${errors.length === 1 ? 'issue' : 'issues'} to fix before saving`
                : dirty
                  ? 'Valid. Unsaved changes.'
                  : 'Valid.'}
            </p>
          </div>
          <div className={s.buttons}>
            <button
              type="button"
              className={k.button}
              disabled={pending || errors.length > 0}
              onClick={() => run('publish')}
            >
              {version ? `Publish version ${version + 1}` : 'Publish version 1'}
            </button>
            <button
              type="button"
              className={k.buttonSecondary}
              disabled={pending || errors.length > 0}
              onClick={() => run('save')}
            >
              Save draft
            </button>
          </div>
          <p role="status" className={result && !result.ok ? k.error : `${k.small} ${k.muted}`}>
            {result ? (result.ok ? result.message : result.errors.join(' ')) : ''}
          </p>
          {slug && version ? (
            <a className={s.viewLink} href={`/s/${slug}`}>
              View the public page
            </a>
          ) : null}
          <div className={s.previewHead}>
            <span className={k.small}>Preview</span>
            <ModeToggle mode={mode} onChange={setMode} />
          </div>
          {vars ? (
            <SystemPreview name={form.name || 'Untitled'} vars={vars} mode={mode} compact />
          ) : null}
        </div>
      </aside>
    </div>
  );
}
