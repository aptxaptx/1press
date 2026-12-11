'use client';

import { useMemo, useState } from 'react';
import { Button, Tag } from '@1press/ui';
import { checkContrast, contrastExport, contrastPrompt } from '@1press/tools/contrast';
import type { ToolOutput } from '@1press/tools/types';
import { ExportPanel } from '../_components/ExportPanel';
import { ColorInput } from '../_components/ColorInput';
import s from '../_components/tools.module.css';
import c from './contrast.module.css';

function Verdict({ pass, label, need }: { pass: boolean; label: string; need: string }) {
  return (
    <li className={c.verdict}>
      <Tag tone={pass ? 'success' : 'danger'}>{pass ? 'Pass' : 'Fail'}</Tag>
      <span>
        {label} <span className={c.need}>needs {need}</span>
      </span>
    </li>
  );
}

export function ContrastTool() {
  const [fg, setFg] = useState('#5d5b7a');
  const [bg, setBg] = useState('#ffffff');
  const result = useMemo(() => checkContrast(fg, bg), [fg, bg]);

  const output: ToolOutput | null = useMemo(() => {
    if (!result) return null;
    return {
      tool: 'contrast-checker',
      tokens: { name: 'Contrast pair' },
      prompt: contrastPrompt(result, fg, bg),
    };
  }, [result, fg, bg]);

  return (
    <div className={s.workspace}>
      <form className={s.controls} onSubmit={(e) => e.preventDefault()} aria-label="Colors">
        <ColorInput label="Text color" value={fg} onChange={setFg} />
        <ColorInput label="Background" value={bg} onChange={setBg} />
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setFg(bg);
            setBg(fg);
          }}
        >
          Swap colors
        </Button>
      </form>

      <div className={s.preview}>
        {result ? (
          <>
            <section
              className={c.sample}
              style={{ color: result.fg, background: result.bg }}
              aria-label="Preview"
            >
              <p className={c.ratio} data-testid="ratio">
                {result.ratioText}:1
              </p>
              <p className={c.large}>Large text reads like this at 24px.</p>
              <p>Body text at 16px. The quick brown fox jumps over the lazy dog.</p>
              <p className={c.small}>Small print at 14px is where low contrast hurts most.</p>
            </section>

            <section className={s.section} aria-labelledby="wcag-title">
              <h2 id="wcag-title" className={s.sectionTitle}>
                WCAG results
              </h2>
              <ul className={c.verdicts}>
                <Verdict pass={result.aaNormal} label="AA body text" need="4.5:1" />
                <Verdict pass={result.aaLarge} label="AA large text" need="3:1" />
                <Verdict pass={result.aaaNormal} label="AAA body text" need="7:1" />
                <Verdict pass={result.aaaLarge} label="AAA large text" need="4.5:1" />
                <Verdict pass={result.ui} label="Icons and control borders" need="3:1" />
              </ul>
            </section>

            <section className={s.section} aria-labelledby="nearest-title">
              <h2 id="nearest-title" className={s.sectionTitle}>
                Nearest passing text color
              </h2>
              <p className={s.help}>
                Same hue, lightness moved as little as possible. Press one to use it.
              </p>
              <div className={c.fixes}>
                {(
                  [
                    ['AA', result.nearestAA],
                    ['AAA', result.nearestAAA],
                    ['3:1', result.nearestUi3],
                  ] as const
                ).map(([label, hex]) => (
                  <button key={label} type="button" className={c.fix} onClick={() => setFg(hex)}>
                    <span className={c.chip} style={{ background: hex }} aria-hidden="true" />
                    <span>
                      <strong>{label}</strong> {hex}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {output ? (
              <ExportPanel
                output={output}
                name="Contrast pair"
                formats={false}
                extra={[
                  {
                    value: 'pair',
                    label: 'Pair JSON',
                    code: JSON.stringify(contrastExport(fg, bg), null, 2),
                    language: 'json',
                  },
                ]}
              />
            ) : null}
          </>
        ) : (
          <p className={s.help} role="status">
            Enter two colors as hex, rgb() or hsl().
          </p>
        )}
      </div>
    </div>
  );
}
