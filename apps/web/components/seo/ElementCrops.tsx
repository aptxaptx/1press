import Link from 'next/link';
import type { ElementCrop } from '@/lib/seo/hubs';
import s from './ElementCrops.module.css';

/** Close-ups of one UI element cut from real screens; each opens its full screen. */
export function ElementCrops({ name, crops }: { name: string; crops: ElementCrop[] }) {
  if (!crops.length) return null;
  return (
    <section aria-labelledby="closeups" className={s.section}>
      <h2 id="closeups" className={s.h2}>
        Close-ups
      </h2>
      <p className={s.lede}>
        The {name.toLowerCase()} on its own, cut from each app&rsquo;s screen.
      </p>
      <ul className={s.list}>
        {crops.map((c) => (
          // Page-wide strips (navbars, footers) span the row so they stay readable.
          <li key={c.id} className={c.width >= c.height * 4 ? s.wide : undefined}>
            <Link href={`/screens/${c.screenId}`} className={s.item}>
              <span className={s.frame}>
                <img
                  src={c.imageUrl}
                  alt={`${c.appName} ${name.toLowerCase()}`}
                  width={c.width}
                  height={c.height}
                  loading="lazy"
                  decoding="async"
                  className={s.img}
                />
              </span>
              <span className={s.app}>{c.appName}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
