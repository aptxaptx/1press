import s from './Capture.module.css';

export interface Pin {
  x: number;
  y: number;
  label: string;
}

/**
 * A full-page capture in a scrollable frame, with numbered callout pins placed by their
 * fractional position on the capture. The list below the frame carries the text for every pin.
 */
export function Capture({
  src,
  alt,
  width,
  height,
  blur,
  pins = [],
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  blur: string | null;
  pins?: Pin[];
}) {
  return (
    <figure className={s.figure}>
      <div className={s.mat}>
        <div className={s.frame} tabIndex={0} aria-label={`${alt}. Scroll to see the full page.`}>
          <div
            className={s.canvas}
            style={{
              aspectRatio: `${width} / ${height}`,
              backgroundImage: blur ? `url(${blur})` : undefined,
            }}
          >
            <img
              src={src}
              alt={alt}
              width={width}
              height={height}
              className={s.img}
              fetchPriority="high"
            />
            {pins.map((p, i) => (
              <span
                key={i}
                className={s.pin}
                style={{
                  left: `${Math.min(Math.max(p.x, 0.02), 0.98) * 100}%`,
                  top: `${Math.min(Math.max(p.y, 0), 1) * 100}%`,
                }}
                aria-hidden="true"
                title={p.label}
              >
                {i + 1}
              </span>
            ))}
          </div>
        </div>
      </div>
      {pins.length > 0 && (
        <figcaption>
          <ol className={s.notes}>
            {pins.map((p, i) => (
              <li key={i}>
                <span className={s.num} aria-hidden="true">
                  {i + 1}
                </span>
                {p.label}
              </li>
            ))}
          </ol>
        </figcaption>
      )}
    </figure>
  );
}
