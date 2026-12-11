'use client';

import { useMemo, useState } from 'react';
import { Button, CodeBlock, CopyButton, Tabs, useToast } from '@1press/ui';
import { EXPORT_FORMATS, exportSystem, type ExportFormatId } from '@1press/tools/exporters';
import type { ToolOutput } from '@1press/tools/types';
import { saveToolOutput } from '../_lib/actions';
import { addPart } from '../_lib/parts';
import s from './tools.module.css';

/**
 * The export panel every tool shares: the prompt, the tokens as JSON, every export format,
 * save to workspace and add to my system. `extra` lets a tool add its own tab (SVG, pair JSON).
 */
export function ExportPanel({
  output,
  name,
  extra,
  formats = true,
}: {
  output: ToolOutput;
  name: string;
  extra?: { value: string; label: string; code: string; language: string }[];
  /** Hide the export formats for tools whose tokens are not a system part (contrast). */
  formats?: boolean;
}) {
  const toast = useToast();
  const [format, setFormat] = useState<ExportFormatId>('css');
  const [saving, setSaving] = useState(false);
  const tokensJson = useMemo(() => JSON.stringify(output.tokens, null, 2), [output.tokens]);
  const exported = useMemo(
    () => (formats ? exportSystem(output.tokens, format, { name }) : ''),
    [formats, output.tokens, format, name],
  );
  const fmt = EXPORT_FORMATS.find((f) => f.id === format);

  async function save() {
    setSaving(true);
    try {
      const res = await saveToolOutput(output.tool, name, {
        tokens: output.tokens,
        prompt: output.prompt,
      });
      if (res.ok) toast({ title: 'Saved to your workspace', tone: 'success' });
      else if (res.reason === 'signed-out' && output.tool === 'system-exporter') {
        // The combined system is made of parts already kept in this browser; do not add it as a part of itself.
        toast({
          title: 'Sign in to save your system',
          description: 'Your parts stay in this browser until then.',
        });
      } else if (res.reason === 'signed-out') {
        addPart(output.tool, output.tokens);
        toast({
          title: 'Saved in this browser',
          description: 'Sign in to keep it in your workspace.',
        });
      } else
        toast({ title: 'Could not save', description: 'Try again in a moment.', tone: 'danger' });
    } finally {
      setSaving(false);
    }
  }

  function addToSystem() {
    addPart(output.tool, output.tokens);
    toast({
      title: 'Added to your system',
      description: 'Open the system exporter to combine it with other tools.',
    });
  }

  function download() {
    if (!fmt) return;
    const blob = new Blob([exported], { type: fmt.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fmt.filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const tabs = [
    {
      value: 'prompt',
      label: 'Prompt',
      content: (
        <div className={s.exportBody}>
          <p className={s.help}>Paste this into Claude Code, Cursor, v0 or any AI tool.</p>
          <CodeBlock code={output.prompt} label="Prompt" />
        </div>
      ),
    },
    {
      value: 'tokens',
      label: 'Tokens',
      content: (
        <div className={s.exportBody}>
          <CodeBlock code={tokensJson} label="tokens.json" language="json" />
        </div>
      ),
    },
    ...(formats
      ? [
          {
            value: 'formats',
            label: 'Export',
            content: (
              <div className={s.exportBody}>
                <div className={s.formatRow}>
                  <label className={s.fieldLabel} htmlFor="export-format">
                    Format
                  </label>
                  <select
                    id="export-format"
                    className={s.select}
                    value={format}
                    onChange={(e) => setFormat(e.target.value as ExportFormatId)}
                  >
                    {EXPORT_FORMATS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                  <Button size="sm" onClick={download}>
                    Download {fmt?.filename}
                  </Button>
                </div>
                <CodeBlock code={exported} label={fmt?.filename ?? format} />
              </div>
            ),
          },
        ]
      : []),
    ...(extra ?? []).map((x) => ({
      value: x.value,
      label: x.label,
      content: (
        <div className={s.exportBody}>
          <CodeBlock code={x.code} label={x.label} language={x.language} />
        </div>
      ),
    })),
  ];

  return (
    <section className={s.export} aria-labelledby="export-title" data-testid="export-panel">
      <div className={s.exportHead}>
        <h2 id="export-title" className={s.exportTitle}>
          Use it
        </h2>
        <div className={s.exportActions}>
          <CopyButton text={output.prompt} label="Copy prompt" variant="primary" />
          <Button size="sm" onClick={save} disabled={saving} data-testid="save-tool">
            {saving ? 'Saving' : 'Save'}
          </Button>
          {formats ? (
            <Button size="sm" variant="ghost" onClick={addToSystem}>
              Add to my system
            </Button>
          ) : null}
        </div>
      </div>
      <Tabs label="Export" tabs={tabs} />
    </section>
  );
}
