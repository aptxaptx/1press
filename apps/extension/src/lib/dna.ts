/**
 * Taste DNA from 1press for one domain.
 *
 * Today the site exposes GET /api/press/dna/<domain> with { domain, status, fresh, error } and a
 * 404 when no card exists yet; the card page /dna/<domain> queues a capture when it is viewed.
 * The popup reads the API, queues a missing card by loading that page once, polls until the card
 * is done, and renders the card when the API carries its fields (requested from main as `card`).
 * Without those fields a done card falls back to a link to the full card.
 */

export interface DnaCard {
  summary: string | null;
  score: number | null;
  palette: { hex: string; label: string | null }[];
  head: string | null;
  body: string | null;
  sizes: number[];
  grid: number | null;
  radius: string | null;
  density: string | null;
  taste: string | null;
}

export type DnaState =
  | { kind: 'reading' }
  | { kind: 'ready'; card: DnaCard }
  | { kind: 'ready-link' }
  | { kind: 'failed'; message: string }
  | { kind: 'busy' }
  | { kind: 'slow' }
  | { kind: 'offline' }
  | { kind: 'unsupported' };

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export interface LoadOptions {
  fetch: Fetch;
  sleep?: (ms: number) => Promise<void>;
  onUpdate?: (state: DnaState) => void;
  maxPolls?: number;
  signal?: { aborted: boolean };
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 300) : null);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function font(v: unknown): string | null {
  if (typeof v === 'string') return str(v);
  if (!isObj(v)) return null;
  const family = str(v.family) ?? str(v.name);
  if (!family) return null;
  const w = num(v.weight) ?? (Array.isArray(v.weights) ? num(v.weights[0]) : null);
  return w ? `${family} ${w}` : family;
}

/** Read the card fields from an API body. Unknown shapes give null, never an error. */
export function readCard(body: unknown): DnaCard | null {
  if (!isObj(body)) return null;
  const c = isObj(body.card) ? body.card : body;
  const paletteRaw = Array.isArray(c.palette) ? c.palette : [];
  const palette: DnaCard['palette'] = [];
  for (const item of paletteRaw) {
    const hex =
      typeof item === 'string' ? item : isObj(item) ? (str(item.hex) ?? str(item.color)) : null;
    if (hex && HEX.test(hex))
      palette.push({
        hex: hex.toLowerCase(),
        label: isObj(item) ? (str(item.label) ?? str(item.role) ?? str(item.name)) : null,
      });
  }
  const type = isObj(c.type) ? c.type : {};
  const rhythm = isObj(c.rhythm) ? c.rhythm : {};
  const fonts = Array.isArray(type.fonts) ? type.fonts.filter(isObj) : [];
  const byRole = (role: string) => fonts.find((f) => f.role === role);
  const radius = typeof rhythm.radius === 'number' ? `${rhythm.radius}px` : str(rhythm.radius);
  const sizes = (Array.isArray(type.sizes) ? type.sizes : [])
    .map((n) => num(n))
    .filter((n): n is number => n !== null && n > 0)
    .slice(0, 8);
  const taste = isObj(c.taste) ? (str(c.taste.label) ?? str(c.taste.id)) : str(c.taste);
  const card: DnaCard = {
    summary: str(c.summary),
    score: num(c.score),
    palette: palette.slice(0, 8),
    head: font(type.head) ?? font(type.heading) ?? font(byRole('head')) ?? font(fonts[0]),
    body: font(type.body) ?? font(byRole('body')) ?? font(fonts[1]),
    sizes,
    grid: num(rhythm.grid),
    radius,
    density: str(rhythm.density),
    taste,
  };
  return card.summary || card.palette.length ? card : null;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Read, queue if missing, and poll until the card is done or we give up. */
export async function loadDna(
  links: { api: string; card: string },
  opts: LoadOptions,
): Promise<DnaState> {
  const sleep = opts.sleep ?? wait;
  const maxPolls = opts.maxPolls ?? 40;
  let queued = false;
  for (let i = 0; i < maxPolls; i++) {
    if (opts.signal?.aborted) return { kind: 'reading' };
    let res: Response;
    try {
      res = await opts.fetch(links.api, { cache: 'no-store', credentials: 'omit' });
    } catch {
      return { kind: 'offline' };
    }
    if (res.status === 400) return { kind: 'unsupported' };
    if (res.status === 429) return { kind: 'busy' };
    if (res.status === 404) {
      if (queued) return { kind: 'busy' };
      queued = true;
      opts.onUpdate?.({ kind: 'reading' });
      try {
        // Viewing the card page queues a capture (ensureDna on the server).
        await opts.fetch(links.card, { credentials: 'omit' });
      } catch {
        return { kind: 'offline' };
      }
      continue;
    }
    if (!res.ok) return { kind: 'offline' };
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      return { kind: 'offline' };
    }
    const card = readCard(body);
    // A stale card keeps its data while it is re-read, so any card on hand is shown at once.
    if (card) return { kind: 'ready', card };
    const status = isObj(body) ? body.status : null;
    if (status === 'done') return { kind: 'ready-link' };
    if (status === 'failed') {
      const message =
        (isObj(body) && str(body.error)) || 'We could not read this site. Try again later.';
      return { kind: 'failed', message };
    }
    opts.onUpdate?.({ kind: 'reading' });
    await sleep(i < 10 ? 1000 : 2000);
  }
  return { kind: 'slow' };
}
