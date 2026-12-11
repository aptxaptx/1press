'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import { Button } from '@1press/ui';
import { slugifyName } from '@1press/tools/exporters';
import {
  MAX_LOGO_NAME,
  generateLogos,
  isValidSvg,
  logoPrompt,
  type LogoConcept,
} from '@1press/tools/logo';
import type { ToolOutput } from '@1press/tools/types';
import { ExportPanel } from '../_components/ExportPanel';
import s from '../_components/tools.module.css';
import c from './logo.module.css';

function downloadSvg(concept: LogoConcept) {
  const blob = new Blob([concept.svg], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slugifyName(concept.name)}-${concept.id}.svg`;
  a.click();
  URL.revokeObjectURL(url);
}

function Mark({ svg }: { svg: string }) {
  // Concepts come from generateLogos (escaped text, no scripts); isValidSvg is a second guard.
  if (!isValidSvg(svg)) return null;
  return <span className={c.mark} dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function LogoTool() {
  const [name, setName] = useState('Northwind');
  const deferredName = useDeferredValue(name);
  const concepts = useMemo(() => generateLogos(deferredName), [deferredName]);
  const [chosenId, setChosenId] = useState<string>('wordmark-serif');
  const chosen = concepts.find((x) => x.id === chosenId) ?? concepts[0] ?? null;

  const output: ToolOutput | null = useMemo(() => {
    if (!chosen) return null;
    const logo = { name: chosen.name, svg: chosen.svg, style: chosen.style };
    return { tool: 'logo-starter', tokens: { name: chosen.name, logo }, prompt: logoPrompt(logo) };
  }, [chosen]);

  const wordmarks = concepts.filter((x) => x.id.startsWith('wordmark'));
  const marks = concepts.filter((x) => !x.id.startsWith('wordmark'));

  function group(title: string, id: string, items: LogoConcept[]) {
    return (
      <section className={s.section} aria-labelledby={id}>
        <h2 id={id} className={s.sectionTitle}>
          {title}
        </h2>
        <ul className={c.grid}>
          {items.map((concept) => {
            const isChosen = chosen?.id === concept.id;
            return (
              <li key={concept.id} className={c.card} data-chosen={isChosen || undefined}>
                <div className={c.stage}>
                  <div className={c.light}>
                    <Mark svg={concept.svg} />
                  </div>
                  <div className={c.dark} aria-hidden="true">
                    <Mark svg={concept.svg} />
                  </div>
                </div>
                <div className={c.foot}>
                  <span className={c.style} id={`logo-${concept.id}`}>
                    {concept.style}
                  </span>
                  <div className={c.actions}>
                    <Button
                      size="sm"
                      variant={isChosen ? 'primary' : 'secondary'}
                      aria-pressed={isChosen}
                      aria-describedby={`logo-${concept.id}`}
                      onClick={() => setChosenId(concept.id)}
                    >
                      {isChosen ? 'Chosen' : 'Use this'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-describedby={`logo-${concept.id}`}
                      onClick={() => downloadSvg(concept)}
                    >
                      Download SVG
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    );
  }

  return (
    <div className={s.workspace}>
      <form className={s.controls} onSubmit={(e) => e.preventDefault()} aria-label="Logo settings">
        <div className={s.field}>
          <label className={s.fieldLabel} htmlFor="logo-name">
            Product name
          </label>
          <input
            id="logo-name"
            className={s.textInput}
            value={name}
            maxLength={MAX_LOGO_NAME}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
            aria-describedby="logo-name-help"
          />
          <p id="logo-name-help" className={s.help}>
            Up to {MAX_LOGO_NAME} characters. Marks use the first letters.
          </p>
        </div>
        <p className={s.help}>
          Every concept is one color and paints with the text color around it, so it works on light
          and dark. Start monochrome; add color only once the shape holds up.
        </p>
        <p className={s.help}>
          These use system fonts. Before you ship, open the SVG in a vector editor and convert the
          text to outlines.
        </p>
      </form>

      <div className={s.preview}>
        {concepts.length === 0 ? (
          <section className={c.empty} aria-live="polite">
            <h2 className={s.sectionTitle}>Type a name to start</h2>
            <p className={s.help}>
              Use letters or numbers. You get six wordmarks and four simple marks.
            </p>
          </section>
        ) : (
          <>
            {group('Wordmarks', 'wordmarks-title', wordmarks)}
            {group('Marks', 'marks-title', marks)}
          </>
        )}

        {output && chosen ? (
          <ExportPanel
            output={output}
            name={chosen.name}
            extra={[
              {
                value: 'svg',
                label: `${slugifyName(chosen.name)}.svg`,
                code: chosen.svg,
                language: 'svg',
              },
            ]}
          />
        ) : null}
      </div>
    </div>
  );
}
