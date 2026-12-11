import type { TasteTokens } from '@1press/taste/press/index';
import { CopyText } from './CopyPrompt';
import styles from './TasteTokensView.module.css';

const ROLES: { key: keyof TasteTokens['color']['light']; label: string }[] = [
  { key: 'canvas', label: 'Canvas' },
  { key: 'surface', label: 'Surface' },
  { key: 'ink', label: 'Text' },
  { key: 'muted', label: 'Muted' },
  { key: 'line', label: 'Line' },
  { key: 'accent', label: 'Accent' },
  { key: 'accentSoft', label: 'Accent soft' },
];

const firstFamily = (stack: string) => stack.split(',')[0]?.replace(/['"]/g, '').trim() ?? stack;

export function TasteTokensView({ tokens }: { tokens: TasteTokens }) {
  const palette = tokens.color[tokens.scheme];
  const json = JSON.stringify(tokens, null, 2);
  const scale = [...tokens.type.scale].sort((a, b) => b - a);
  return (
    <div className={styles.wrap}>
      <div className={styles.group}>
        <h3 className={styles.heading}>Color, {tokens.scheme} scheme</h3>
        <ul className={styles.swatches}>
          {ROLES.map((r) => (
            <li key={r.key} className={styles.swatch}>
              <span className={styles.chip} style={{ background: palette[r.key] }} />
              <span className={styles.role}>{r.label}</span>
              <code className={styles.hex}>{palette[r.key]}</code>
            </li>
          ))}
        </ul>
      </div>
      <div className={styles.columns}>
        <div className={styles.group}>
          <h3 className={styles.heading}>Type</h3>
          <p className={styles.meta}>
            Headlines {firstFamily(tokens.type.head.family)} {tokens.type.head.weight}. Body{' '}
            {firstFamily(tokens.type.body.family)} {tokens.type.body.weight}.
          </p>
          <ul className={styles.scale}>
            {scale.map((size) => (
              <li key={size}>
                <code className={styles.hex}>{size}px</code>
                <span
                  className={styles.sample}
                  style={{
                    fontFamily: tokens.type.head.family,
                    fontWeight: tokens.type.head.weight,
                    fontSize: `${Math.min(size, 40)}px`,
                  }}
                >
                  Aa
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.group}>
          <h3 className={styles.heading}>Shape and rhythm</h3>
          <div className={styles.shapes}>
            <span className={styles.shape} style={{ borderRadius: tokens.radius.control }}>
              {tokens.radius.control}px
            </span>
            <span className={styles.shape} style={{ borderRadius: tokens.radius.card }}>
              {tokens.radius.card}px
            </span>
          </div>
          <p className={styles.meta}>
            {tokens.space.grid}px grid, {tokens.space.gap}px gaps, {tokens.density} density.
            {tokens.radius.pill ? ' Pill buttons.' : ''}
          </p>
        </div>
      </div>
      <details className={styles.json}>
        <summary className={styles.summary}>Tokens as JSON</summary>
        <div className={styles.code}>
          <div className={styles.codeBar}>
            <span>tokens.json</span>
            <CopyText text={json} label="Copy tokens JSON" />
          </div>
          <pre tabIndex={0}>{json}</pre>
        </div>
      </details>
    </div>
  );
}
