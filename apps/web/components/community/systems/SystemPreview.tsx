import type { CSSProperties } from 'react';
import type { PreviewVars } from '@1press/community/preview';
import s from './preview.module.css';

/**
 * The live component preview: button, input, card, nav, modal, table, toast and tabs drawn only
 * with the system's tokens (scoped --sys-* custom properties). Static markup, no hooks, so the
 * server page and the client editor share it. The preview is inert: it shows, it does not act.
 */
export function SystemPreview({
  name,
  vars,
  mode,
  compact = false,
}: {
  name: string;
  vars: PreviewVars;
  mode: 'light' | 'dark';
  compact?: boolean;
}) {
  return (
    <div
      className={[s.root, compact && s.compact].filter(Boolean).join(' ')}
      style={{ ...(vars as CSSProperties), colorScheme: mode }}
      data-mode={mode}
      data-testid="system-preview"
      inert
    >
      <div className={s.nav}>
        <span className={s.brand}>{name}</span>
        <span className={s.navLinks}>
          <span className={s.navActive}>Overview</span>
          <span>Invoices</span>
          <span>Team</span>
        </span>
        <span className={s.primary}>New invoice</span>
      </div>

      <div className={s.body}>
        <div className={s.card}>
          <p className={s.eyebrowless}>Monthly revenue</p>
          <p className={s.headline}>$48,210</p>
          <p className={s.muted}>Up 12% from last month. Paid invoices only.</p>
          <div className={s.buttons}>
            <span className={s.primary}>Send report</span>
            <span className={s.secondary}>Export</span>
            <span className={s.ghost}>Details</span>
          </div>
        </div>

        <div className={s.card}>
          <p className={s.cardTitle}>Invite a teammate</p>
          <label className={s.field}>
            <span className={s.label}>Work email</span>
            <input className={s.input} type="email" defaultValue="ada@studio.com" readOnly />
          </label>
          <label className={s.field}>
            <span className={s.label}>Role</span>
            <input
              className={`${s.input} ${s.focused}`}
              type="text"
              defaultValue="Editor"
              readOnly
            />
          </label>
          <span className={`${s.primary} ${s.block}`}>Send invite</span>
        </div>

        {compact ? null : (
          <div className={`${s.card} ${s.wide}`}>
            <div className={s.tabs}>
              <span className={s.tabActive}>Activity</span>
              <span className={s.tab}>Payouts</span>
              <span className={s.tab}>Settings</span>
            </div>
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col">Customer</th>
                  <th scope="col">Status</th>
                  <th scope="col" className={s.num}>
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Northwind</td>
                  <td>
                    <span className={s.badgeSuccess}>Paid</span>
                  </td>
                  <td className={s.num}>$1,200.00</td>
                </tr>
                <tr>
                  <td>Globex</td>
                  <td>
                    <span className={s.badgeWarning}>Due soon</span>
                  </td>
                  <td className={s.num}>$860.50</td>
                </tr>
                <tr>
                  <td>Initech</td>
                  <td>
                    <span className={s.badgeDanger}>Overdue</span>
                  </td>
                  <td className={s.num}>$2,040.00</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {compact ? null : (
          <div className={s.stage}>
            <div className={s.modal}>
              <p className={s.cardTitle}>Archive this invoice?</p>
              <p className={s.muted}>You can restore it from the archive for 30 days.</p>
              <div className={s.modalActions}>
                <span className={s.secondary}>Cancel</span>
                <span className={s.primary}>Archive</span>
              </div>
            </div>
            <div className={s.toast}>
              <span className={s.dot} />
              Invoice sent to Northwind
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
