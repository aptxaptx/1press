import type { CSSProperties } from 'react';
import { fontFamily } from '@1press/community/preview';
import { contrastRatio } from '@1press/community/exports';
import { REQUIRED_COLOR_ROLES, type SystemTokens } from '@1press/community/systems';
import { FONT_ALIASES } from '@/lib/community/fontAliases';
import s from './tokens.module.css';

function Swatch({ color }: { color: string | undefined }) {
  if (!color) return <span className={s.none}>none</span>;
  return (
    <span className={s.swatchCell}>
      <span className={s.swatch} style={{ background: color }} aria-hidden="true" />
      <code className={s.code}>{color}</code>
    </span>
  );
}

/** Token tables for /s/[slug]: colors as swatches, type, spacing, radius, shadow and motion. */
export function TokenTables({ tokens }: { tokens: SystemTokens }) {
  const roles = Array.from(
    new Set<string>([
      ...REQUIRED_COLOR_ROLES,
      ...Object.keys(tokens.color.light),
      ...Object.keys(tokens.color.dark),
    ]),
  );
  const lightInk = tokens.color.light.ink;
  const darkInk = tokens.color.dark.ink;
  const lightCanvas = tokens.color.light.canvas;
  const darkCanvas = tokens.color.dark.canvas;
  const scale = Object.entries(tokens.type.scale).sort((a, b) => a[1].size - b[1].size);
  const spacing = Object.entries(tokens.spacing.scale).sort((a, b) => a[1] - b[1]);
  const maxSpace = Math.max(1, ...spacing.map(([, v]) => v));

  return (
    <div
      className={s.groups}
      style={
        {
          '--sys-accent': tokens.color.light.accent,
          '--sys-soft': tokens.color.light['accent-soft'],
          '--sys-surface': tokens.color.light.surface,
          '--sys-line': tokens.color.light.line,
        } as CSSProperties
      }
    >
      <section className={s.group} aria-labelledby="tok-color">
        <h3 id="tok-color" className={s.h3}>
          Color
        </h3>
        {lightInk && lightCanvas && darkInk && darkCanvas ? (
          <p className={s.note}>
            Text on canvas: {contrastRatio(lightInk, lightCanvas).toFixed(1)}:1 light,{' '}
            {contrastRatio(darkInk, darkCanvas).toFixed(1)}:1 dark.
          </p>
        ) : null}
        <div className={s.scroll}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">Role</th>
                <th scope="col">Light</th>
                <th scope="col">Dark</th>
              </tr>
            </thead>
            <tbody>
              {roles.map((r) => (
                <tr key={r}>
                  <th scope="row">{r}</th>
                  <td>
                    <Swatch color={tokens.color.light[r]} />
                  </td>
                  <td>
                    <Swatch color={tokens.color.dark[r]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={s.group} aria-labelledby="tok-type">
        <h3 id="tok-type" className={s.h3}>
          Type
        </h3>
        <ul className={s.fonts}>
          {Object.entries(tokens.type.fonts).map(([role, f]) => (
            <li key={role}>
              <span className={s.muted}>{role}</span>{' '}
              <span style={{ fontFamily: fontFamily(f.stack, FONT_ALIASES) }}>
                {f.stack[0]} {f.weight}
              </span>
            </li>
          ))}
        </ul>
        <div className={s.scroll}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">Step</th>
                <th scope="col">Sample</th>
                <th scope="col">Size</th>
                <th scope="col">Line height</th>
                <th scope="col">Weight</th>
              </tr>
            </thead>
            <tbody>
              {scale.map(([name, step]) => {
                const font = tokens.type.fonts[step.font ?? 'body'] ?? tokens.type.fonts.body;
                return (
                  <tr key={name}>
                    <th scope="row">{name}</th>
                    <td>
                      <span
                        className={s.sample}
                        style={{
                          fontSize: Math.min(step.size, 40),
                          lineHeight: step.lineHeight,
                          fontWeight: step.weight,
                          fontFamily: font ? fontFamily(font.stack, FONT_ALIASES) : undefined,
                        }}
                      >
                        {step.size >= 28 ? 'One press' : 'Taste in one press'}
                      </span>
                    </td>
                    <td className={s.num}>{step.size}px</td>
                    <td className={s.num}>{step.lineHeight}</td>
                    <td className={s.num}>{step.weight}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className={s.group} aria-labelledby="tok-space">
        <h3 id="tok-space" className={s.h3}>
          Spacing
        </h3>
        <p className={s.note}>{tokens.spacing.base}px grid.</p>
        <ul className={s.bars}>
          {spacing.map(([name, v]) => (
            <li key={name}>
              <span className={s.barName}>{name}</span>
              <span className={s.bar} style={{ width: `${Math.max(2, (v / maxSpace) * 100)}%` }} />
              <span className={s.num}>{v}px</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={s.group} aria-labelledby="tok-shape">
        <h3 id="tok-shape" className={s.h3}>
          Radius and shadow
        </h3>
        <ul className={s.shapes}>
          {Object.entries(tokens.radius).map(([name, v]) => (
            <li key={`r-${name}`}>
              <span className={s.shape} style={{ borderRadius: Math.min(v, 9999) }} />
              <span>
                {name} <span className={s.muted}>{v >= 999 ? 'pill' : `${v}px`}</span>
              </span>
            </li>
          ))}
          {Object.entries(tokens.shadow).map(([name, v]) => (
            <li key={`s-${name}`}>
              <span
                className={`${s.shape} ${s.shadowShape}`}
                style={{ boxShadow: v, borderRadius: Math.min(tokens.radius.card ?? 10, 24) }}
              />
              <span>
                {name} <code className={s.code}>{v}</code>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className={s.group} aria-labelledby="tok-motion">
        <h3 id="tok-motion" className={s.h3}>
          Motion
        </h3>
        <table className={s.table}>
          <tbody>
            {Object.entries(tokens.motion.duration).map(([name, v]) => (
              <tr key={`d-${name}`}>
                <th scope="row">duration {name}</th>
                <td className={s.num}>{v}ms</td>
              </tr>
            ))}
            {Object.entries(tokens.motion.easing).map(([name, v]) => (
              <tr key={`e-${name}`}>
                <th scope="row">easing {name}</th>
                <td>
                  <code className={s.code}>{v}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
