'use client';

import Link from 'next/link';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { Button, CodeBlock, Tabs } from '@1press/ui';
import { EXPORT_FORMATS, exportAll, type ExportFormat } from '@1press/tools/exporters';
import {
  DEFAULT_SYSTEM_NAME,
  completeSystem,
  mergeTokens,
  systemCoverage,
  systemPrompt,
  type SystemSection,
} from '@1press/tools/system';
import type { ToolId, ToolOutput, ToolTokens } from '@1press/tools/types';
import { ExportPanel } from '../_components/ExportPanel';
import { parseParts, readPartsRaw, removePart, subscribeParts, type Parts } from '../_lib/parts';
import { TOOLS, findTool } from '../_lib/registry';
import s from '../_components/tools.module.css';
import c from './system.module.css';

/** Sentinel for the server render, so the empty state does not flash before localStorage is read. */
const SERVER = '\u0000server';

/** Tools whose output is a system part, in the order the empty state suggests them. */
const PART_TOOLS: ToolId[] = [
  'color-palette',
  'type-scale',
  'spacing-radius',
  'icon-picker',
  'logo-starter',
  'screenshot-to-tokens',
];

const SECTION_LABELS: Record<SystemSection, string> = {
  color: 'Color',
  type: 'Type',
  space: 'Spacing, radius, shadow and motion',
  icons: 'Icons',
  logo: 'Logo',
};

function download(format: ExportFormat, text: string) {
  const blob = new Blob([text], { type: format.mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = format.filename;
  a.click();
  URL.revokeObjectURL(url);
}

function toolName(id: ToolId): string {
  return findTool(id)?.name ?? id;
}

export function SystemTool() {
  const raw = useSyncExternalStore(subscribeParts, readPartsRaw, () => SERVER);
  const [name, setName] = useState('');
  const systemName = name.trim() || DEFAULT_SYSTEM_NAME;

  const ready = raw !== SERVER;
  // Oldest first, so a newer part replaces an older one that covers the same section.
  const parts = useMemo(() => {
    if (!ready) return [];
    const list: { tool: ToolId; tokens: ToolTokens; at: string }[] = [];
    for (const [tool, part] of Object.entries(parseParts(raw)) as [ToolId, Parts[ToolId]][]) {
      if (
        tool === 'system-exporter' ||
        !findTool(tool) ||
        !part ||
        typeof part !== 'object' ||
        !part.tokens
      )
        continue;
      list.push({ tool, tokens: part.tokens, at: String(part.at ?? '') });
    }
    return list.sort((a, b) => a.at.localeCompare(b.at));
  }, [raw, ready]);

  const merged = useMemo(
    () => mergeTokens(...parts.map((p) => p.tokens), { name: systemName }),
    [parts, systemName],
  );
  const coverage = useMemo(() => systemCoverage(merged), [merged]);
  const files = useMemo(() => exportAll(merged, { name: systemName }), [merged, systemName]);
  const output: ToolOutput = useMemo(
    () => ({
      tool: 'system-exporter',
      tokens: completeSystem(merged),
      prompt: systemPrompt(merged),
    }),
    [merged],
  );

  /** Which part supplies each section: the newest part that has it. */
  function sourceOf(section: SystemSection): ToolId | null {
    for (let i = parts.length - 1; i >= 0; i--)
      if (parts[i]?.tokens[section]) return parts[i]!.tool;
    return null;
  }

  if (!ready) {
    return (
      <p className={s.help} role="status">
        Reading your saved parts
      </p>
    );
  }

  if (parts.length === 0) {
    return (
      <section className={c.empty} aria-labelledby="empty-title" data-testid="system-empty">
        <h2 id="empty-title" className={s.sectionTitle}>
          Your system has no parts yet
        </h2>
        <p className={s.help}>
          Open a tool, make something you like, then press Add to my system. Parts stay in this
          browser until you export them. Anything you leave out is filled with the 1press defaults.
        </p>
        <ul className={c.toolLinks}>
          {PART_TOOLS.map((id) => {
            const t = TOOLS.find((x) => x.id === id);
            return t ? (
              <li key={id}>
                <Link href={t.href} className={c.toolLink}>
                  <span className={c.toolName}>{t.name}</span>
                  <span className={s.help}>{t.summary}</span>
                </Link>
              </li>
            ) : null;
          })}
        </ul>
      </section>
    );
  }

  const tabs = EXPORT_FORMATS.map((f) => ({
    value: f.id,
    label: f.label,
    content: (
      <div className={c.file}>
        <div className={c.fileHead}>
          <code className={c.filename}>{f.filename}</code>
          <Button size="sm" onClick={() => download(f, files[f.id])}>
            Download {f.filename}
          </Button>
        </div>
        <CodeBlock code={files[f.id]} label={f.filename} />
      </div>
    ),
  }));

  return (
    <div className={s.workspace}>
      <form
        className={s.controls}
        onSubmit={(e) => e.preventDefault()}
        aria-label="System settings"
      >
        <div className={s.field}>
          <label className={s.fieldLabel} htmlFor="system-name">
            System name
          </label>
          <input
            id="system-name"
            className={s.textInput}
            value={name}
            placeholder={DEFAULT_SYSTEM_NAME}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
          />
        </div>

        <fieldset className={c.fieldset}>
          <legend className={s.fieldLabel}>Parts</legend>
          <ul className={c.parts} data-testid="system-parts">
            {parts.map((p) => (
              <li key={p.tool} className={c.part}>
                <span className={c.partText}>
                  <span className={c.partName}>{toolName(p.tool)}</span>
                  <span className={s.help}>
                    {Number.isNaN(Date.parse(p.at))
                      ? 'Saved in this browser'
                      : `Added ${new Date(p.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => removePart(p.tool)}
                  aria-label={`Remove ${toolName(p.tool)}`}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
          <p className={s.help}>
            Add more from the <Link href="/tools">other tools</Link>.
          </p>
        </fieldset>
      </form>

      <div className={s.preview}>
        <section className={s.section} aria-labelledby="coverage-title">
          <h2 id="coverage-title" className={s.sectionTitle}>
            What is in it
          </h2>
          <ul className={c.coverage}>
            {coverage.map(({ section, source }) => {
              const from = source === 'tool' ? sourceOf(section) : null;
              return (
                <li key={section} className={c.cover} data-source={source}>
                  <span className={c.coverName}>{SECTION_LABELS[section]}</span>
                  <span className={c.coverFrom}>
                    {from
                      ? `From ${toolName(from)}`
                      : source === 'default'
                        ? '1press default'
                        : 'Not included'}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section className={s.section} aria-labelledby="files-title">
          <h2 id="files-title" className={s.sectionTitle}>
            Files
          </h2>
          <p className={s.help}>Every file carries a credit line back to 1press.</p>
          <Tabs label="Export formats" tabs={tabs} />
        </section>

        <ExportPanel output={output} name={systemName} formats={false} />
      </div>
    </div>
  );
}
