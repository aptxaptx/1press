import type { ReactNode } from 'react';
import s from './Table.module.css';

export function Table({
  caption,
  head,
  rows,
}: {
  caption?: string;
  head: ReactNode[];
  rows: ReactNode[][];
}) {
  return (
    <div className={s.wrap} tabIndex={0} role="region" aria-label={caption ?? 'Table'}>
      <table className={s.table}>
        {caption ? <caption className={s.caption}>{caption}</caption> : null}
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
