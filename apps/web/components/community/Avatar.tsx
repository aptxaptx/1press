import s from './kit.module.css';

export function Avatar({
  name,
  url,
  size = 48,
}: {
  name: string;
  url?: string | null;
  size?: number;
}) {
  const initial = (name.trim()[0] ?? '1').toUpperCase();
  return (
    <span
      className={s.avatar}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
      aria-hidden="true"
    >
      {url ? <img src={url} alt="" width={size} height={size} /> : initial}
    </span>
  );
}
