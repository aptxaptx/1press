'use client';

import { useMemo, useRef, useState, type DragEvent } from 'react';
import { Button } from '@1press/ui';
import {
  screenshotPrompt,
  screenshotToTokens,
  type ColorRoles,
  type ScreenshotResult,
} from '@1press/tools/quantize';
import type { ToolOutput } from '@1press/tools/types';
import { ExportPanel } from '../_components/ExportPanel';
import s from '../_components/tools.module.css';
import { RampRows, ThemePreviews, labelColor } from '../color-palette/PaletteViews';
import c from './screenshot.module.css';

/** Images are scaled down to this width before sampling; plenty for a palette. */
const MAX_WIDTH = 400;
const MAX_BYTES = 20 * 1024 * 1024;

interface Loaded {
  result: ScreenshotResult;
  thumb: string;
  label: string;
}

/** Draw any image source to a small canvas and read its colors. Runs only in the browser. */
function analyze(source: CanvasImageSource, width: number, height: number, label: string): Loaded {
  const scale = Math.min(1, MAX_WIDTH / width);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('no-canvas');
  ctx.drawImage(source, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  return {
    result: screenshotToTokens(data.data, w, h),
    thumb: canvas.toDataURL('image/png'),
    label,
  };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** A made-up settings page: lavender canvas, white card, navy text bars, one violet button. */
function drawSample(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 520;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no-canvas');
  ctx.fillStyle = '#f3f2fa';
  ctx.fillRect(0, 0, 800, 520);
  // Top bar
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 800, 56);
  ctx.fillStyle = '#e3e1f0';
  ctx.fillRect(0, 56, 800, 2);
  roundRect(ctx, 32, 20, 88, 16, 4, '#1c1b3a');
  roundRect(ctx, 600, 14, 168, 28, 14, '#5b45e0');
  // Heading and lede
  roundRect(ctx, 32, 96, 320, 28, 6, '#1c1b3a');
  roundRect(ctx, 32, 140, 460, 12, 4, '#5d5b7a');
  roundRect(ctx, 32, 162, 380, 12, 4, '#5d5b7a');
  // Card
  roundRect(ctx, 32, 204, 736, 280, 16, '#e3e1f0');
  roundRect(ctx, 34, 206, 732, 276, 14, '#ffffff');
  for (let i = 0; i < 4; i++) {
    const y = 236 + i * 56;
    roundRect(ctx, 64, y, 200, 14, 4, '#1c1b3a');
    roundRect(ctx, 64, y + 22, 300, 10, 4, '#5d5b7a');
    roundRect(ctx, 680, y + 4, 52, 28, 14, i === 1 ? '#5b45e0' : '#e3e1f0');
    if (i < 3) {
      ctx.fillStyle = '#e3e1f0';
      ctx.fillRect(64, y + 44, 672, 1);
    }
  }
  return canvas;
}

const ROLE_LABELS: { key: keyof ColorRoles; label: string }[] = [
  { key: 'canvas', label: 'Canvas' },
  { key: 'ink', label: 'Text' },
  { key: 'accent', label: 'Accent' },
  { key: 'muted', label: 'Muted text' },
  { key: 'line', label: 'Lines' },
];

export function ScreenshotTool() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const output: ToolOutput | null = useMemo(
    () =>
      loaded
        ? {
            tool: 'screenshot-to-tokens',
            tokens: loaded.result.tokens,
            prompt: screenshotPrompt(loaded.result),
          }
        : null,
    [loaded],
  );

  async function readFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!file.type.startsWith('image/')) {
      setError('That file is not an image. Try a PNG, JPG or WebP screenshot.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('That image is over 20 MB. Try a smaller screenshot.');
      return;
    }
    setBusy(true);
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      setLoaded(analyze(img, img.naturalWidth, img.naturalHeight, file.name));
    } catch {
      setError('Could not read that image. Try another file.');
    } finally {
      URL.revokeObjectURL(url);
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  function loadSample() {
    setError(null);
    try {
      const canvas = drawSample();
      setLoaded(analyze(canvas, canvas.width, canvas.height, 'Sample page'));
    } catch {
      setError('Could not draw the sample in this browser.');
    }
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragging(false);
    void readFile(e.dataTransfer.files[0]);
  }

  const result = loaded?.result;
  const color = result?.tokens.color;

  return (
    <div className={s.workspace}>
      <form className={s.controls} onSubmit={(e) => e.preventDefault()} aria-label="Screenshot">
        <label
          className={c.drop}
          data-dragging={dragging || undefined}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className={c.file}
            onChange={(e) => void readFile(e.target.files?.[0])}
          />
          <span className={c.dropTitle}>Drop a screenshot here</span>
          <span className={c.dropHelp}>or press to choose a file</span>
        </label>
        <Button variant="ghost" size="sm" onClick={loadSample}>
          Try a sample page
        </Button>
        <p className={s.help}>Your image never leaves this browser.</p>
      </form>

      <div className={s.preview} aria-busy={busy || undefined}>
        {error ? (
          <p className={c.error} role="alert">
            {error}
          </p>
        ) : null}

        {!loaded || !result || !color ? (
          <section className={c.empty} aria-live="polite">
            <h2 className={s.sectionTitle}>{busy ? 'Reading colors' : 'No image yet'}</h2>
            <p className={s.help}>
              Add a screenshot of any app or site. You get its main colors, a guess at which color
              does which job, and a full palette built from them.
            </p>
          </section>
        ) : (
          <>
            <section className={s.section} aria-labelledby="found-title" aria-live="polite">
              <h2 id="found-title" className={s.sectionTitle}>
                Colors found
              </h2>
              <div className={c.found}>
                <img className={c.thumb} src={loaded.thumb} alt={`${loaded.label}, scaled down`} />
                <ol className={c.swatches} data-testid="swatches">
                  {result.swatches.map((sw) => (
                    <li key={sw.hex} className={c.swatchRow}>
                      <span className={c.chip} style={{ background: sw.hex }} aria-hidden="true" />
                      <span className={c.hex}>{sw.hex}</span>
                      <span className={c.bar} aria-hidden="true">
                        <span style={{ inlineSize: `${Math.max(2, sw.share * 100)}%` }} />
                      </span>
                      <span className={c.share}>{Math.round(sw.share * 100)}%</span>
                    </li>
                  ))}
                </ol>
              </div>
            </section>

            <section className={s.section} aria-labelledby="roles-title">
              <h2 id="roles-title" className={s.sectionTitle}>
                Roles
              </h2>
              <p className={s.help}>Our best guess at the job each color does on the page.</p>
              <ul className={c.roles}>
                {ROLE_LABELS.map(({ key, label }) => {
                  const hex = result.roles[key];
                  return (
                    <li key={key} className={c.role}>
                      <span
                        className={c.roleChip}
                        style={hex ? { background: hex, color: labelColor(hex) } : undefined}
                        data-empty={hex ? undefined : true}
                        aria-hidden="true"
                      />
                      <span className={c.roleName}>{label}</span>
                      <span className={c.hex}>{hex ?? 'Not found'}</span>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className={s.section} aria-labelledby="ramps-title">
              <h2 id="ramps-title" className={s.sectionTitle}>
                Palette
              </h2>
              <p className={s.help}>
                Ramps and themes built from the accent, adjusted so every text pair passes contrast.
              </p>
              <RampRows tokens={color} />
              <ThemePreviews tokens={color} />
            </section>

            {output ? <ExportPanel output={output} name="From screenshot" /> : null}
          </>
        )}
      </div>
    </div>
  );
}
