import type { TaggingEval } from '@/lib/admin/data';
import { fmtDateTime, fmtInt, fmtRatio } from '@/lib/admin/format';
import s from '../admin.module.css';

export function EvalTable({ evals }: { evals: TaggingEval[] }) {
  return (
    <div className={s.tableWrap}>
      <table className={s.table}>
        <thead>
          <tr>
            <th scope="col">Tagger</th>
            <th scope="col" className={s.num}>
              Labels
            </th>
            <th scope="col" className={s.num}>
              Type accuracy
            </th>
            <th scope="col" className={s.num}>
              Precision
            </th>
            <th scope="col" className={s.num}>
              Recall
            </th>
            <th scope="col" className={s.num}>
              F1
            </th>
            <th scope="col">Run</th>
          </tr>
        </thead>
        <tbody>
          {evals.map((e) => (
            <tr key={e.id}>
              <th scope="row" className={s.rowHead}>
                {e.tagger}
                {e.model ? <span className={s.muted}> {e.model}</span> : null}
              </th>
              <td className={s.num}>{fmtInt(e.labels)}</td>
              <td className={s.num}>{fmtRatio(e.screen_type_accuracy)}</td>
              <td className={s.num}>{fmtRatio(e.elements_precision)}</td>
              <td className={s.num}>{fmtRatio(e.elements_recall)}</td>
              <td className={s.num}>{fmtRatio(e.elements_f1)}</td>
              <td className={s.nowrap}>{fmtDateTime(e.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
