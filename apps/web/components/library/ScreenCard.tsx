import Link from 'next/link';
import type { ScreenCard as Card } from '@/lib/library/queries';
import s from './ScreenCard.module.css';

const TYPE_NAMES: Record<string, string> = { 'error-404': '404 page' };

export function typeLabel(type: string | null): string {
  if (!type) return 'Screen';
  return TYPE_NAMES[type] ?? type.charAt(0).toUpperCase() + type.slice(1).replace(/-/g, ' ');
}

/**
 * One library card: a fixed 16:10 crop of the top of the screen (no layout shift), a blurred
 * placeholder while it loads, and on hover the full capture scrolls by slowly as a preview.
 */
export function ScreenCard({ card, priority = false }: { card: Card; priority?: boolean }) {
  // On hover the full capture (fetched only then) scrolls past the 16:10 frame.
  const ratio = card.height / Math.max(card.width, 1);
  const travel = Math.max(0, Math.min(ratio - 0.625, 8));
  return (
    <article className={s.card}>
      <Link href={`/screens/${card.id}`} className={s.link} prefetch={false}>
        <div
          className={s.frame}
          style={{
            backgroundImage: card.blur ? `url(${card.blur})` : undefined,
            ['--travel' as string]: `${(-travel / ratio) * 100}%`,
            ['--duration' as string]: `${Math.max(2, travel * 1.6)}s`,
          }}
        >
          <img
            src={card.thumbUrl}
            alt={card.altText}
            width={640}
            height={400}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding="async"
            className={s.img}
          />
          {travel > 0 && (
            <img src={card.fullUrl} alt="" aria-hidden="true" loading="lazy" className={s.full} />
          )}
        </div>
        <span className={s.title}>{card.title}</span>
      </Link>
      <p className={s.meta}>
        <Link href={`/a/${card.appSlug}`} className={s.app}>
          {card.appName}
        </Link>
        <span aria-hidden="true">·</span>
        <span>{typeLabel(card.screenType)}</span>
        {card.pulls > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span>
              {card.pulls} {card.pulls === 1 ? 'pull' : 'pulls'}
            </span>
          </>
        )}
      </p>
    </article>
  );
}
