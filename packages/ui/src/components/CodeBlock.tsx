import { CopyButton } from './CopyButton';
import s from './CodeBlock.module.css';

export function CodeBlock({
  code,
  label,
  language,
}: {
  code: string;
  label?: string;
  language?: string;
}) {
  return (
    <figure className={s.block}>
      <figcaption className={s.bar}>
        <span className={s.label}>{label ?? language ?? 'Code'}</span>
        <CopyButton text={code} variant="ghost" label="Copy" />
      </figcaption>
      <pre className={s.pre} tabIndex={0}>
        <code>{code}</code>
      </pre>
    </figure>
  );
}
