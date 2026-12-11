import type { ReactNode } from 'react';
import type { Count } from '@/lib/admin/data';
import { fmtInt, fmtPct } from '@/lib/admin/format';
import s from '../admin.module.css';

/** One number with its label. `value` null shows a plain note instead of a number. */
export function Stat({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: ReactNode | null;
  note?: ReactNode;
  tone?: 'danger' | 'warning';
}) {
  return (
    <div className={s.stat}>
      <dt className={s.statLabel}>{label}</dt>
      <dd className={s.statValueWrap}>
        {value === null ? (
          <span className={s.statEmpty}>{note ?? 'No data yet'}</span>
        ) : (
          <>
            <span className={`${s.statValue} ${tone ? s[tone] : ''}`}>{value}</span>
            {note ? <span className={s.statNote}>{note}</span> : null}
          </>
        )}
      </dd>
    </div>
  );
}

export function Stats({ children }: { children: ReactNode }) {
  return <dl className={s.stats}>{children}</dl>;
}

export function Empty({ children = 'No data yet.' }: { children?: ReactNode }) {
  return <p className={s.empty}>{children}</p>;
}

export function Section({
  id,
  title,
  lede,
  children,
}: {
  id: string;
  title: string;
  lede?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={s.section} aria-labelledby={`${id}-h`} id={id}>
      <h2 id={`${id}-h`} className={s.h2}>
        {title}
      </h2>
      {lede ? <p className={s.sectionLede}>{lede}</p> : null}
      {children}
    </section>
  );
}

/** A small two-column table of counts with a share column. */
export function CountTable({
  title,
  keyLabel,
  rows,
  labels,
}: {
  title: string;
  keyLabel: string;
  rows: Count[];
  labels?: Record<string, string>;
}) {
  const total = rows.reduce((a, r) => a + r.n, 0);
  return (
    <div className={s.panel}>
      <h3 className={s.h3}>{title}</h3>
      {rows.length === 0 || total === 0 ? (
        <Empty />
      ) : (
        <table className={s.table} aria-label={title}>
          <thead>
            <tr>
              <th scope="col">{keyLabel}</th>
              <th scope="col" className={s.num}>
                Count
              </th>
              <th scope="col" className={s.num}>
                Share
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row" className={s.rowHead}>
                  {labels?.[r.key] ?? r.key}
                </th>
                <td className={s.num}>{fmtInt(r.n)}</td>
                <td className={`${s.num} ${s.muted}`}>{fmtPct(r.n, total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
