import type { ReactNode } from 'react';
import s from './Prose.module.css';

export interface ProseSection {
  id: string;
  title: string;
  body: ReactNode;
}

/** Info pages: title, lede, an on-this-page list and plain sections. */
export function Prose({
  title,
  lede,
  updated,
  sections,
  children,
}: {
  title: string;
  lede: ReactNode;
  updated?: string;
  sections: ProseSection[];
  children?: ReactNode;
}) {
  return (
    <div className={s.page}>
      <header className={s.header}>
        <h1 className={s.title}>{title}</h1>
        <p className={s.lede}>{lede}</p>
        {updated ? <p className={s.updated}>Last updated {updated}</p> : null}
      </header>
      <div className={s.layout}>
        {sections.length > 2 ? (
          <nav aria-label="On this page" className={s.toc}>
            <ol>
              {sections.map((x) => (
                <li key={x.id}>
                  <a href={`#${x.id}`}>{x.title}</a>
                </li>
              ))}
            </ol>
          </nav>
        ) : (
          <span />
        )}
        <div className={s.body}>
          {sections.map((x) => (
            <section key={x.id} id={x.id} aria-labelledby={`${x.id}-h`} className={s.section}>
              <h2 id={`${x.id}-h`} className={s.h2}>
                {x.title}
              </h2>
              {x.body}
            </section>
          ))}
          {children}
        </div>
      </div>
    </div>
  );
}
