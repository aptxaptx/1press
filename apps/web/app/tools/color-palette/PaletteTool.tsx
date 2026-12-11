'use client';

import { useMemo, useState } from 'react';
import { generatePalette, palettePrompt } from '@1press/tools/palette';
import type { ToolOutput } from '@1press/tools/types';
import { ExportPanel } from '../_components/ExportPanel';
import { ColorInput } from '../_components/ColorInput';
import s from '../_components/tools.module.css';
import p from './palette.module.css';
import { ContrastTable, RampRows, ThemePreviews } from './PaletteViews';

const TINTS = [
  { value: 0, label: 'Gray', help: 'Pure grays' },
  { value: 0.012, label: 'Soft', help: 'A hint of the brand hue' },
  { value: 0.024, label: 'Tinted', help: 'Clearly tinted' },
] as const;

export function PaletteTool() {
  const [brand, setBrand] = useState('#5b45e0');
  const [tint, setTint] = useState<number>(0.012);
  const tokens = useMemo(() => generatePalette(brand, { neutralTint: tint }), [brand, tint]);
  const output: ToolOutput = useMemo(
    () => ({
      tool: 'color-palette',
      tokens: { name: 'Color palette', color: tokens },
      prompt: palettePrompt(tokens),
    }),
    [tokens],
  );

  return (
    <div className={s.workspace}>
      <form
        className={s.controls}
        onSubmit={(e) => e.preventDefault()}
        aria-label="Palette settings"
      >
        <ColorInput label="Brand color" value={brand} onChange={setBrand} />
        <fieldset className={`${s.field} ${p.fieldset}`}>
          <legend className={s.fieldLabel}>Neutral tint</legend>
          <div className={s.segmented}>
            {TINTS.map((t) => (
              <label key={t.label} title={t.help}>
                <input
                  type="radio"
                  name="tint"
                  value={t.value}
                  checked={tint === t.value}
                  onChange={() => setTint(t.value)}
                />
                {t.label}
              </label>
            ))}
          </div>
          <p className={s.help}>How much of the brand hue the grays carry.</p>
        </fieldset>
      </form>

      <div className={s.preview}>
        <section className={s.section} aria-labelledby="ramps-title">
          <h2 id="ramps-title" className={s.sectionTitle}>
            Ramps
          </h2>
          <p className={s.help}>
            50 is lightest, 950 is darkest. Use steps for hover and pressed states.
          </p>
          <RampRows tokens={tokens} />
        </section>

        <section className={s.section} aria-labelledby="themes-title">
          <h2 id="themes-title" className={s.sectionTitle}>
            Light and dark
          </h2>
          <ThemePreviews tokens={tokens} />
        </section>

        <ContrastTable tokens={tokens} />

        <ExportPanel output={output} name="Color palette" />
      </div>
    </div>
  );
}
