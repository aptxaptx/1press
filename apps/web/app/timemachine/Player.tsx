'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { nearestFrame, type Frame, type Step } from '@/lib/timemachine/parse';
import s from './timemachine.module.css';

const SPEEDS = [1, 10, 60] as const;
const media = (dir: string, file: string) => `/timemachine/media/${dir}/${file}`;
const time = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});
const phaseName = (p: number) => (p === 11 ? 'Finish' : `Phase ${p}`);

export function Player({
  frames,
  steps,
  repo,
}: {
  frames: Frame[];
  steps: Step[];
  repo: string | null;
}) {
  const [phase, setPhase] = useState('all');
  const [page, setPage] = useState('all');
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(10);

  const phases = useMemo(
    () => [...new Set(frames.map((f) => f.phase).filter((p): p is number => p !== null))].sort((a, b) => a - b),
    [frames],
  );
  const pages = useMemo(() => [...new Set(frames.map((f) => f.path))].sort(), [frames]);
  const shown = useMemo(
    () =>
      frames.filter(
        (f) => (phase === 'all' || String(f.phase) === phase) && (page === 'all' || f.path === page),
      ),
    [frames, phase, page],
  );
  const current = shown[Math.min(index, shown.length - 1)];
  const marks = useMemo(
    () =>
      shown.length
        ? steps
            .filter((st) => phase === 'all' || String(st.phase) === phase)
            .map((st) => ({ step: st, at: nearestFrame(shown, st.at) }))
        : [],
    [steps, shown, phase],
  );

  useEffect(() => setIndex(0), [phase, page]);

  useEffect(() => {
    if (!playing || shown.length < 2) return;
    const id = setInterval(() => {
      setIndex((i) => {
        if (i >= shown.length - 1) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, 1000 / speed);
    return () => clearInterval(id);
  }, [playing, speed, shown.length]);

  // Warm the next frames so playback does not stall on the network.
  useEffect(() => {
    for (let k = 1; k <= Math.min(speed, 8); k++) {
      const f = shown[index + k];
      if (f) new Image().src = media('frames', f.file);
    }
  }, [index, shown, speed]);

  return (
    <>
      <section aria-labelledby="play-h" className={s.section}>
        <h2 id="play-h" className={s.h2}>
          Playback
        </h2>
        <div className={s.filters}>
          <label className={s.small}>
            Phase
            <select value={phase} onChange={(e) => setPhase(e.target.value)} className={s.select}>
              <option value="all">All phases</option>
              {phases.map((p) => (
                <option key={p} value={p}>
                  {phaseName(p)}
                </option>
              ))}
            </select>
          </label>
          <label className={s.small}>
            Page
            <select value={page} onChange={(e) => setPage(e.target.value)} className={s.select}>
              <option value="all">All pages</option>
              {pages.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
        </div>

        {current ? (
          <figure className={s.stage}>
            <img
              src={media('frames', current.file)}
              alt={`The site at ${current.path}, ${time.format(current.at)} UTC`}
              width={1280}
              height={800}
              className={s.frame}
              data-testid="tm-frame"
              data-file={current.file}
            />
            <figcaption className={s.caption}>
              <span>
                {time.format(current.at)} UTC · {current.path}
                {current.task ? ` · ${current.task}` : ''}
              </span>
              {current.note ? <span className={s.muted}>{current.note}</span> : null}
            </figcaption>
          </figure>
        ) : (
          <p className={s.muted}>No frames match these filters yet.</p>
        )}

        <div className={s.controls}>
          <button
            type="button"
            className={s.play}
            onClick={() => {
              if (index >= shown.length - 1) setIndex(0);
              setPlaying((p) => !p);
            }}
            disabled={shown.length < 2}
          >
            {playing ? 'Pause' : 'Play'}
          </button>
          <div role="radiogroup" aria-label="Speed" className={s.speeds}>
            {SPEEDS.map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={speed === v}
                className={s.speed}
                onClick={() => setSpeed(v)}
              >
                {v}x
              </button>
            ))}
          </div>
          <span className={s.count} aria-live="off">
            {shown.length ? index + 1 : 0} / {shown.length}
          </span>
        </div>
        <div className={s.scrubber}>
          <input
            type="range"
            min={0}
            max={Math.max(shown.length - 1, 0)}
            value={Math.min(index, Math.max(shown.length - 1, 0))}
            onChange={(e) => {
              setPlaying(false);
              setIndex(Number(e.target.value));
            }}
            aria-label="Scrub through the build"
            className={s.range}
          />
          <div className={s.marks}>
            {marks.map(({ step, at }) => (
              <button
                key={step.dir}
                type="button"
                className={s.mark}
                style={{ left: `${shown.length > 1 ? (at / (shown.length - 1)) * 100 : 0}%` }}
                onClick={() => {
                  setPlaying(false);
                  setIndex(at);
                }}
                aria-label={`Jump to ${step.task}`}
                title={step.task}
              />
            ))}
          </div>
        </div>
      </section>

      <Compare steps={steps} />

      <section aria-labelledby="steps-h" className={s.section}>
        <h2 id="steps-h" className={s.h2}>
          Milestones
        </h2>
        <ol className={s.steps}>
          {[...steps].reverse().map((st) => (
            <li key={st.dir} className={s.step}>
              <span className={s.stepHead}>
                <strong>{st.task}</strong>
                <span className={s.muted}>{time.format(st.at)} UTC</span>
              </span>
              <span>{st.summary}</span>
              <span className={s.links}>
                {st.commit ? (
                  repo ? (
                    <a href={`${repo}/commit/${st.commit}`}>Commit {st.commit}</a>
                  ) : (
                    <code>{st.commit}</code>
                  )
                ) : null}
                {repo ? (
                  <>
                    <a href={`${repo}/blob/main/docs/DECISIONS.md`}>Decisions</a>
                    <a href={`${repo}/blob/main/docs/IMPROVEMENTS.md`}>Improvements</a>
                  </>
                ) : null}
                {st.tests ? <span className={s.muted}>{st.tests}</span> : null}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

function Compare({ steps }: { steps: Step[] }) {
  const [a, setA] = useState(steps[0]?.dir ?? '');
  const [b, setB] = useState(steps[steps.length - 1]?.dir ?? '');
  const [width, setWidth] = useState<'1440' | '390'>('1440');
  const [diff, setDiff] = useState(false);
  const sa = steps.find((x) => x.dir === a);
  const sb = steps.find((x) => x.dir === b);
  const common = useMemo(
    () => (sa && sb ? sa.pages.filter((p) => sb.pages.includes(p)) : []),
    [sa, sb],
  );
  const [page, setPage] = useState('home');
  const pg = common.includes(page) ? page : (common[0] ?? '');
  const srcA = sa && pg ? media(sa.dir, `${pg}-${width}.webp`) : null;
  const srcB = sb && pg ? media(sb.dir, `${pg}-${width}.webp`) : null;

  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!diff || !srcA || !srcB || !canvas.current) return;
    let cancelled = false;
    const load = (src: string) =>
      new Promise<HTMLImageElement>((res, rej) => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = rej;
        img.src = src;
      });
    Promise.all([load(srcA), load(srcB)]).then(([ia, ib]) => {
      const c = canvas.current;
      if (cancelled || !c) return;
      c.width = Math.max(ia.naturalWidth, ib.naturalWidth);
      c.height = Math.max(ia.naturalHeight, ib.naturalHeight);
      const ctx = c.getContext('2d')!;
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(ia, 0, 0);
      ctx.globalCompositeOperation = 'difference';
      ctx.drawImage(ib, 0, 0);
    }, () => undefined);
    return () => {
      cancelled = true;
    };
  }, [diff, srcA, srcB]);

  if (steps.length < 1) return null;
  const option = (st: Step) => (
    <option key={st.dir} value={st.dir}>
      {st.task} · {time.format(st.at)}
    </option>
  );
  return (
    <section aria-labelledby="compare-h" className={s.section}>
      <h2 id="compare-h" className={s.h2}>
        Compare two steps
      </h2>
      <div className={s.filters}>
        <label className={s.small}>
          Before
          <select value={a} onChange={(e) => setA(e.target.value)} className={s.select}>
            {steps.map(option)}
          </select>
        </label>
        <label className={s.small}>
          After
          <select value={b} onChange={(e) => setB(e.target.value)} className={s.select}>
            {steps.map(option)}
          </select>
        </label>
        <label className={s.small}>
          Page
          <select value={pg} onChange={(e) => setPage(e.target.value)} className={s.select}>
            {common.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label className={s.small}>
          Width
          <select
            value={width}
            onChange={(e) => setWidth(e.target.value as '1440' | '390')}
            className={s.select}
          >
            <option value="1440">1440px</option>
            <option value="390">390px</option>
          </select>
        </label>
        <label className={s.toggle}>
          <input type="checkbox" checked={diff} onChange={(e) => setDiff(e.target.checked)} />
          Show pixel difference
        </label>
      </div>
      {srcA && srcB ? (
        diff ? (
          <canvas
            ref={canvas}
            className={s.diff}
            aria-label="Pixel difference: unchanged areas are black, changes are bright"
            role="img"
          />
        ) : (
          <div className={s.pair} data-width={width}>
            <figure>
              <img src={srcA} alt={`${pg} at ${sa?.task}`} loading="lazy" />
              <figcaption className={s.muted}>Before · {sa?.task}</figcaption>
            </figure>
            <figure>
              <img src={srcB} alt={`${pg} at ${sb?.task}`} loading="lazy" />
              <figcaption className={s.muted}>After · {sb?.task}</figcaption>
            </figure>
          </div>
        )
      ) : (
        <p className={s.muted}>These two steps share no recorded page.</p>
      )}
    </section>
  );
}
