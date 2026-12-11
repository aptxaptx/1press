import type { ReactNode } from 'react';
import type { ExampleBlock, MdBlock } from '@1press/tools/learn/client';
import s from '../learn.module.css';
import { Quiz } from './LessonClient';
import { glossaryText, inline, type GlossaryContext } from './Prose';

/** A do or dont example. A plain function (not a component) so glossary linking stays in order. */
function example(block: ExampleBlock, ctx: GlossaryContext, key?: number): ReactNode {
  const isDo = block.type === 'do';
  return (
    <figure key={key} className={`${s.example} ${isDo ? s.exampleDo : s.exampleDont}`}>
      <figcaption className={s.exampleHead}>
        <span className={s.exampleLabel}>{isDo ? 'Do' : 'Don’t'}</span>
        {block.caption ? <span className={s.exampleCaption}>{block.caption}</span> : null}
      </figcaption>
      <p>{glossaryText(block.text, ctx)}</p>
    </figure>
  );
}

/**
 * Render a lesson AST with our own components. Built eagerly in document order so that the
 * glossary context links each term at its first occurrence on the page.
 */
export function renderLessonBlocks(blocks: readonly MdBlock[], ctx: GlossaryContext): ReactNode[] {
  const out: ReactNode[] = [];
  let quizIndex = 0;
  const quizTotal = blocks.filter((b) => b.type === 'quiz').length;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i] as MdBlock;
    switch (b.type) {
      case 'heading':
        out.push(
          b.level === 2 ? (
            <h2 key={i}>{inline(b.children, ctx, false)}</h2>
          ) : (
            <h3 key={i}>{inline(b.children, ctx, false)}</h3>
          ),
        );
        break;
      case 'paragraph':
        out.push(<p key={i}>{inline(b.children, ctx)}</p>);
        break;
      case 'quote':
        out.push(
          <blockquote key={i}>
            <p>{inline(b.children, ctx)}</p>
          </blockquote>,
        );
        break;
      case 'list': {
        const items = b.items.map((item, j) => <li key={j}>{inline(item, ctx)}</li>);
        out.push(b.ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>);
        break;
      }
      case 'do':
      case 'dont': {
        const next = blocks[i + 1];
        if (next && (next.type === 'do' || next.type === 'dont') && next.type !== b.type) {
          // A do and dont side by side, so the contrast reads at a glance.
          out.push(
            <div key={i} className={s.pair}>
              {example(b, ctx)}
              {example(next, ctx)}
            </div>,
          );
          i++;
        } else {
          out.push(example(b, ctx, i));
        }
        break;
      }
      case 'quiz':
        out.push(
          <Quiz
            key={i}
            index={quizIndex}
            total={quizTotal}
            question={b.question}
            options={b.options}
            why={b.why}
          />,
        );
        quizIndex++;
        break;
    }
  }
  return out;
}
