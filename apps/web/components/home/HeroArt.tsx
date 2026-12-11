/**
 * Hand-drawn style hero scene: a hot-air balloon lifts a phone of pressed screens over
 * floating islands of UI, through grainy pastel clouds. Ink outlines, flat pastel fills,
 * film grain on top. Pure SVG so it themes, scales and costs no image request.
 */
export function HeroArt({ className }: { className?: string }) {
  const ink = '#241a47';
  return (
    <svg
      viewBox="0 0 640 560"
      className={className}
      overflow="visible"
      role="img"
      aria-label="A hot-air balloon carries a phone full of app screens over floating islands of interface cards"
    >
      <defs>
        <filter id="ha-grain" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" />
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncA type="table" tableValues="0 0.22" />
          </feComponentTransfer>
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
        <filter id="ha-soft" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="18" />
        </filter>
        <filter id="ha-wobble">
          <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="3" />
          <feDisplacementMap in="SourceGraphic" scale="3" />
        </filter>
        <linearGradient id="ha-balloon" x1="0" x2="1">
          <stop offset="0" stopColor="#b9a4ff" />
          <stop offset="0.55" stopColor="#9d7bff" />
          <stop offset="1" stopColor="#7c55f0" />
        </linearGradient>
        <linearGradient id="ha-island" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#7fd1c7" />
          <stop offset="1" stopColor="#4f9e9a" />
        </linearGradient>
      </defs>

      {/* Clouds */}
      <g className="haClouds" filter="url(#ha-soft)" opacity="0.95">
        <ellipse cx="420" cy="430" rx="230" ry="110" fill="#ffc2d6" />
        <ellipse cx="220" cy="470" rx="200" ry="90" fill="#bfd7ff" />
        <ellipse cx="560" cy="330" rx="120" ry="90" fill="#cdbcff" />
        <ellipse cx="120" cy="330" rx="110" ry="70" fill="#d9ecff" />
      </g>
      <g className="haClouds" filter="url(#ha-grain)">
        <ellipse cx="420" cy="430" rx="230" ry="110" fill="#ffc2d6" opacity="0.6" />
        <ellipse cx="220" cy="470" rx="200" ry="90" fill="#bfd7ff" opacity="0.6" />
      </g>

      <g
        filter="url(#ha-wobble)"
        stroke={ink}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Stars */}
        <path d="M86 92l6 14 14 6-14 6-6 14-6-14-14-6 14-6z" fill="#fff6c9" />
        <path d="M560 70l4 9 9 4-9 4-4 9-4-9-9-4 9-4z" fill="#fff6c9" />
        <path d="M600 210l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill="#ffd9e6" />

        {/* Small balloon */}
        <path
          d="M110 200c0-22 16-38 34-38s34 16 34 38c0 20-20 36-34 46-14-10-34-26-34-46z"
          fill="#ffb4c8"
        />
        <path d="M144 162c-8 14-10 54 0 84M144 162c8 14 10 54 0 84" fill="none" />
        <path d="M134 250l-4 14h28l-4-14" fill="#ffe1b0" />
        <path d="M137 240l-3 10M151 240l3 10" fill="none" />

        {/* Main balloon */}
        <path
          d="M250 170c0-74 52-128 116-128s116 54 116 128c0 68-62 116-116 150-54-34-116-82-116-150z"
          fill="url(#ha-balloon)"
        />
        <path d="M366 42c-30 40-40 190 0 278M366 42c30 40 40 190 0 278" fill="none" />
        <path d="M268 140c60 18 136 18 196 0" fill="none" opacity="0.5" />
        {/* Face on the balloon */}
        <path d="M340 168q4-6 8 0M384 168q4-6 8 0" fill="none" />
        <path d="M352 192q14 12 28 0" fill="none" />
        <circle cx="334" cy="186" r="6" fill="#ffb4c8" stroke="none" />
        <circle cx="398" cy="186" r="6" fill="#ffb4c8" stroke="none" />

        {/* Ropes */}
        <path d="M330 300l-20 56M402 300l20 56M352 318l-8 38M380 318l8 38" fill="none" />

        {/* Phone basket */}
        <rect x="296" y="352" width="140" height="176" rx="22" fill="#ffffff" />
        <rect x="308" y="370" width="116" height="140" rx="10" fill="#f3efff" />
        <path d="M352 360h28" />
        {/* Pressed screen inside the phone */}
        <rect x="318" y="380" width="96" height="14" rx="4" fill="#9d7bff" stroke="none" />
        <rect x="318" y="402" width="44" height="40" rx="6" fill="#ffc2d6" stroke="none" />
        <rect x="370" y="402" width="44" height="40" rx="6" fill="#bfe6df" stroke="none" />
        <rect x="318" y="450" width="96" height="8" rx="4" fill="#d6ccf5" stroke="none" />
        <rect x="318" y="464" width="70" height="8" rx="4" fill="#d6ccf5" stroke="none" />
        <rect x="318" y="482" width="52" height="18" rx="9" fill="#ff6f57" stroke="none" />

        {/* Left island with a pricing card */}
        <path
          d="M60 420c40-16 120-16 160 0-8 30-30 58-80 70-50-12-72-40-80-70z"
          fill="url(#ha-island)"
        />
        <path d="M86 450l10 30M190 450l-12 28M140 470v40" fill="none" opacity="0.6" />
        <rect x="96" y="356" width="88" height="66" rx="10" fill="#ffffff" />
        <path d="M110 374h40M110 390h60M110 404h30" fill="none" />
        <rect x="150" y="400" width="24" height="12" rx="6" fill="#ff6f57" stroke="none" />

        {/* Right island with a toggle and a tiny tree */}
        <path
          d="M480 300c30-12 96-12 126 0-6 24-24 44-63 52-39-8-57-28-63-52z"
          fill="url(#ha-island)"
        />
        <rect x="500" y="262" width="58" height="30" rx="15" fill="#ffffff" />
        <circle cx="543" cy="277" r="10" fill="#9d7bff" />
        <path d="M584 296v-26" />
        <circle cx="584" cy="262" r="12" fill="#ffb4c8" />

        {/* Tiny birds */}
        <path d="M200 90q8-8 16 0q8-8 16 0M470 120q6-6 12 0q6-6 12 0" fill="none" />
      </g>
    </svg>
  );
}
