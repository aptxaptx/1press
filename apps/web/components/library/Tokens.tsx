import type { PatternTokens } from '@1press/taste';
import s from './Tokens.module.css';

const firstFamily = (stack: string) => stack.split(',')[0]!.replace(/["']/g, '').trim();

/** Tokens as swatches and scales, for study. Exact values; the credit sits with the exports. */
export function Tokens({ tokens }: { tokens: PatternTokens }) {
  const colors = Object.entries(tokens.colors);
  return (
    <div className={s.grid}>
      {colors.length > 0 && (
        <section aria-labelledby="tok-color">
          <h3 id="tok-color" className={s.h}>
            Color
          </h3>
          <ul className={s.swatches}>
            {colors.map(([name, hex]) => (
              <li key={name} className={s.swatch}>
                <span className={s.chip} style={{ background: hex }} aria-hidden="true" />
                <span className={s.name}>{name}</span>
                <code className={s.code}>{hex}</code>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="tok-type">
        <h3 id="tok-type" className={s.h}>
          Type
        </h3>
        <dl className={s.list}>
          <dt>Headings</dt>
          <dd>{firstFamily(tokens.fonts.heading)}</dd>
          <dt>Body</dt>
          <dd>{firstFamily(tokens.fonts.body)}</dd>
          {tokens.fonts.mono && (
            <>
              <dt>Mono</dt>
              <dd>{firstFamily(tokens.fonts.mono)}</dd>
            </>
          )}
          {tokens.typeScale.length > 0 && (
            <>
              <dt>Scale</dt>
              <dd>{tokens.typeScale.join(' · ')} px</dd>
            </>
          )}
        </dl>
      </section>
      <section aria-labelledby="tok-space">
        <h3 id="tok-space" className={s.h}>
          Space and shape
        </h3>
        <dl className={s.list}>
          {tokens.spacing.length > 0 && (
            <>
              <dt>Spacing</dt>
              <dd>{tokens.spacing.join(' · ')} px</dd>
            </>
          )}
          {tokens.radius.length > 0 && (
            <>
              <dt>Radius</dt>
              <dd className={s.radii}>
                {tokens.radius.map((r) => (
                  <span key={r} className={s.radius} style={{ borderRadius: `${r}px` }}>
                    {r}
                  </span>
                ))}
              </dd>
            </>
          )}
        </dl>
      </section>
    </div>
  );
}
