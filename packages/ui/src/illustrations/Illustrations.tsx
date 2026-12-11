/*
 * Original 1press line illustrations: the little press and friends.
 * Hand-drawn feel through slightly uneven paths and round caps. Navy line (ink) with violet accents.
 * Colors come from tokens, so both themes stay readable.
 */
import type { SVGProps } from 'react';
import s from './Illustrations.module.css';

type Props = SVGProps<SVGSVGElement> & { title?: string; size?: number };

function Frame({
  title,
  size = 160,
  viewBox = '0 0 160 160',
  children,
  className,
  ...rest
}: Props & { viewBox?: string }) {
  const labelled = Boolean(title);
  return (
    <svg
      viewBox={viewBox}
      width={size}
      height={size}
      role={labelled ? 'img' : undefined}
      aria-hidden={labelled ? undefined : true}
      className={[s.art, className].filter(Boolean).join(' ')}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

/** The mascot: a small hand press with a screw, a handle and two dot eyes. */
export function PressMascot(props: Props) {
  return (
    <Frame {...props}>
      {/* handle bar */}
      <path className={s.line} d="M38 30.5c14 -1.2 30 -1 42 -.6 14 .4 29 .2 42 1" />
      <circle className={s.accentFill} cx="36" cy="30.5" r="5" />
      <circle className={s.accentFill} cx="124" cy="31" r="5" />
      {/* screw */}
      <path className={s.line} d="M80 31v22" />
      <path className={s.thin} d="M74 37.5l12 -2.5M74 43.5l12 -2.5M74 49.5l12 -2.5" />
      {/* body */}
      <path
        className={s.line}
        d="M46.5 56c11-1.6 56-1.4 67.5-.3 1.6 9 1.2 39 .3 47.6-12 1.3-55.5 1.1-67.6 .2-1.3-9-1.5-38.5-.2-47.5z"
      />
      {/* face */}
      <circle className={s.inkFill} cx="67" cy="76" r="3" />
      <circle className={s.inkFill} cx="93" cy="76" r="3" />
      <path className={s.thin} d="M73.5 86c3.5 3 9.5 3 13 0" />
      {/* platen */}
      <path className={s.accent} d="M52 104.5c8 1.6 48 1.6 56 0" />
      {/* bed and paper */}
      <path className={s.line} d="M28 122.5c30 -1.4 74 -1.2 104 .2" />
      <path className={s.paper} d="M58 111.5l44 -.4 3 11.5-50 .3z" />
      <path className={s.thin} d="M64 116h20M64 119h28" />
      {/* legs */}
      <path className={s.line} d="M40 123l-3 13M120 123l3 13" />
    </Frame>
  );
}

/** The roller used by the Press animation. Rolls horizontally; animate with the `rolling` class. */
export function PressRoller({ rolling = false, ...props }: Props & { rolling?: boolean }) {
  return (
    <Frame viewBox="0 0 160 80" size={props.size ?? 160} {...props}>
      <path className={s.line} d="M20 18c40 -1.5 80 -1.5 120 0" />
      <path className={s.line} d="M20 18v-8M140 18v-8" />
      <path className={s.line} d="M80 18v12" />
      <g className={rolling ? s.spin : undefined} style={{ transformOrigin: '80px 50px' }}>
        <ellipse className={s.line} cx="80" cy="50" rx="46" ry="19" />
        <path className={s.accent} d="M48 44c20 -3 44 -3 64 0M44 52c22 -3 50 -3 72 0" />
      </g>
      <path className={s.accent} d="M14 74c44 -1 88 -1 132 0" />
    </Frame>
  );
}

/** Empty state: the press with a blank sheet and a little question. */
export function EmptyState(props: Props) {
  return (
    <Frame {...props}>
      <path className={s.paper} d="M44 34l58 -1.5 1.5 86 -59 1z" />
      <path className={s.thin} d="M56 50h30M56 58h20" />
      <path className={s.accent} d="M112 44c8 -6 20 -2 19 7-.8 6-8 7-9 13" />
      <circle className={s.accentFill} cx="121.5" cy="72" r="2.5" />
      <path className={s.line} d="M30 130c34 -1.6 66 -1.4 100 .2" />
      <circle className={s.inkFill} cx="64" cy="92" r="2.6" />
      <circle className={s.inkFill} cx="82" cy="92" r="2.6" />
      <path className={s.thin} d="M68 102c2.5 -1.6 7.5 -1.6 10 0" />
    </Frame>
  );
}

/** Error state: the press tipped over with a crumpled sheet. */
export function ErrorState(props: Props) {
  return (
    <Frame {...props}>
      <g transform="rotate(-14 80 88)">
        <path
          className={s.line}
          d="M46.5 60c11-1.6 56-1.4 67.5-.3 1.6 9 1.2 39 .3 47.6-12 1.3-55.5 1.1-67.6 .2-1.3-9-1.5-38.5-.2-47.5z"
        />
        <path className={s.thin} d="M62 76l8 6M70 76l-8 6M90 76l8 6M98 76l-8 6" />
        <path className={s.thin} d="M72 94c4 -3 12 -3 16 0" />
        <path className={s.line} d="M80 60V38M64 38h32" />
      </g>
      <path className={s.line} d="M22 132c40 -1.4 76 -1.2 116 .2" />
      <path className={s.paper} d="M118 112l9 -4 8 6-2 10-10 2-7-6z" />
      <path className={s.accent} d="M30 40l6 6M134 34l-6 7M124 22l-2 8" />
    </Frame>
  );
}

/** Loading state: the roller over a sheet. Rolls unless reduced motion is on. */
export function LoadingState(props: Props) {
  return (
    <Frame {...props}>
      <path className={s.paper} d="M30 100l100 -.5 1 26-101 .5z" />
      <g className={s.roll}>
        <ellipse className={s.line} cx="80" cy="82" rx="30" ry="14" />
        <path className={s.accent} d="M58 78c14 -2 30 -2 44 0M56 85c16 -2 32 -2 48 0" />
        <path className={s.line} d="M80 68V46M62 46h36" />
      </g>
      <path className={s.thin} d="M40 112h40M40 118h56" />
    </Frame>
  );
}
