import type { CSSProperties } from 'react';
import type { DrillSpec } from '@1press/tools/learn/client';
import s from '../learn.module.css';

/**
 * Renders a drill variant from its data spec. Drill values are literal hex and px (they are the
 * thing being judged), so they are applied inline; everything around them uses tokens. Nothing
 * inside is interactive: buttons and inputs are drawn, not real controls.
 */
const SHADOWS = {
  none: 'none',
  soft: '0 1px 2px rgb(28 27 58 / 0.06), 0 8px 24px rgb(28 27 58 / 0.08)',
  heavy: '0 10px 30px rgb(0 0 0 / 0.35)',
} as const;

const PREVIEW_INK = '#1c1b3a';
const PREVIEW_MUTED = '#5d5b7a';
const PREVIEW_LINE = '#e3e1f0';

export function DrillPreview({ spec }: { spec: DrillSpec }) {
  switch (spec.kind) {
    case 'button-row': {
      const justify =
        spec.align === 'start' ? 'flex-start' : spec.align === 'end' ? 'flex-end' : 'space-between';
      return (
        <div className={s.stage}>
          <div
            style={{
              display: 'flex',
              gap: spec.gap,
              justifyContent: justify,
              width: '100%',
              flexWrap: 'wrap',
            }}
          >
            {spec.buttons.map((b, i) => {
              const style: CSSProperties = {
                display: 'inline-flex',
                alignItems: 'center',
                height: spec.height,
                padding: '0 16px',
                borderRadius: spec.radius,
                fontWeight: 600,
                fontSize: 14,
                whiteSpace: 'nowrap',
                border: '1px solid transparent',
              };
              if (b.variant === 'primary')
                Object.assign(style, { background: b.color, color: '#ffffff' });
              else if (b.variant === 'secondary')
                Object.assign(style, {
                  borderColor: b.color,
                  color: b.color,
                  background: 'transparent',
                });
              else Object.assign(style, { color: b.color, background: 'transparent' });
              return (
                <span key={i} style={style}>
                  {b.label}
                </span>
              );
            })}
          </div>
        </div>
      );
    }
    case 'type-stack':
      return (
        <div className={s.stage}>
          <div style={{ display: 'grid', gap: spec.gap, maxWidth: spec.maxWidth, width: '100%' }}>
            {spec.lines.map((l, i) => (
              <p
                key={i}
                style={{
                  fontSize: l.size,
                  fontWeight: l.weight,
                  color: l.color,
                  lineHeight: l.lineHeight ?? 1.4,
                  margin: 0,
                }}
              >
                {l.text}
              </p>
            ))}
          </div>
        </div>
      );
    case 'card':
      return (
        <div className={s.stage} style={{ background: '#f3f2fa' }}>
          <div
            style={{
              width: '100%',
              padding: spec.padding,
              borderRadius: spec.radius,
              background: spec.background,
              border: spec.border ? `1px solid ${spec.border}` : 'none',
              boxShadow: SHADOWS[spec.shadow],
              display: 'grid',
              gap: 8,
            }}
          >
            <p
              style={{
                fontSize: spec.titleSize,
                fontWeight: 600,
                color: PREVIEW_INK,
                margin: 0,
                lineHeight: 1.3,
              }}
            >
              {spec.title}
            </p>
            <p
              style={{ fontSize: spec.bodySize, color: PREVIEW_MUTED, margin: 0, lineHeight: 1.5 }}
            >
              {spec.body}
            </p>
            {spec.action ? (
              <p style={{ fontSize: 14, fontWeight: 600, color: '#5b45e0', margin: 0 }}>
                {spec.action}
              </p>
            ) : null}
          </div>
        </div>
      );
    case 'form-field':
      return (
        <div className={s.stage}>
          <div style={{ display: 'grid', gap: spec.labelGap, width: '100%' }}>
            {spec.labelPosition === 'above' ? (
              <span style={{ fontSize: 14, fontWeight: 600, color: PREVIEW_INK }}>
                {spec.label}
              </span>
            ) : null}
            <span
              style={{
                display: 'flex',
                alignItems: 'center',
                height: spec.height,
                padding: '0 12px',
                border: `1px solid ${spec.error ? '#c2413a' : spec.border}`,
                borderRadius: 10,
                background: '#ffffff',
                color: '#8d8ba6',
                fontSize: 16,
              }}
            >
              {spec.placeholder}
            </span>
            {spec.error ? (
              <span style={{ fontSize: 14, color: '#c2413a' }}>{spec.error}</span>
            ) : null}
            {spec.helper ? (
              <span style={{ fontSize: 14, color: PREVIEW_MUTED }}>{spec.helper}</span>
            ) : null}
          </div>
        </div>
      );
    case 'list-row':
      return (
        <div className={s.stage}>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, width: '100%' }}>
            {spec.rows.map((r, i) => (
              <li
                key={i}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  minHeight: spec.rowHeight,
                  borderBottom:
                    spec.dividers && i < spec.rows.length - 1
                      ? `1px solid ${PREVIEW_LINE}`
                      : 'none',
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: spec.iconSize,
                    height: spec.iconSize,
                    borderRadius: 6,
                    background: '#ebe7ff',
                    flex: 'none',
                  }}
                />
                <span style={{ display: 'grid', flex: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 15, fontWeight: spec.titleWeight, color: PREVIEW_INK }}>
                    {r.title}
                  </span>
                  {r.detail ? (
                    <span style={{ fontSize: 13, color: PREVIEW_MUTED }}>{r.detail}</span>
                  ) : null}
                </span>
                {r.meta ? (
                  <span style={{ fontSize: 13, color: spec.metaColor, whiteSpace: 'nowrap' }}>
                    {r.meta}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      );
    case 'color-pair':
      return (
        <div className={s.stage} style={{ background: spec.background }}>
          <p
            style={{
              color: spec.foreground,
              fontSize: spec.size,
              fontWeight: spec.weight,
              margin: 0,
            }}
          >
            {spec.text}
          </p>
        </div>
      );
  }
}
