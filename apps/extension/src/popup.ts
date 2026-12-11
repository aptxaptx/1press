/**
 * The 1press popup: the current site's Taste DNA card and a Save to 1press action.
 * It reads the active tab's URL through activeTab (granted only when the user clicks the action),
 * talks only to the 1press origin, and writes every server value as text, never as HTML.
 */
import { loadDna, type DnaCard, type DnaState } from './lib/dna';
import { parseSite, siteLinks } from './lib/site';

const BASE = __ONEPRESS_BASE__;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} missing`);
  return el as T;
};

async function currentUrl(): Promise<string | null> {
  // ?url= lets tests and the "open in a tab" view drive the popup without a real active tab.
  // popup.html is not web accessible, so only the extension itself can open it with a parameter.
  const param = new URLSearchParams(location.search).get('url');
  if (param) return param;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab?.url ?? null;
  } catch {
    return null;
  }
}

function show(id: string, on: boolean) {
  $(id).hidden = !on;
}

function message(lead: string, detail: string, retry = false) {
  $('state-lead').textContent = lead;
  $('state-detail').textContent = detail;
  show('retry', retry);
  show('state', true);
}

function fact(list: HTMLElement, term: string, value: string | null) {
  if (!value) return;
  const row = document.createElement('div');
  const dt = document.createElement('dt');
  const dd = document.createElement('dd');
  dt.textContent = term;
  dd.textContent = value;
  row.append(dt, dd);
  list.append(row);
}

function renderCard(card: DnaCard) {
  $('summary').textContent = card.summary ?? '';
  show('summary', !!card.summary);

  const swatches = $('swatches');
  swatches.replaceChildren();
  for (const c of card.palette) {
    const li = document.createElement('li');
    li.className = 'swatch';
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.style.background = c.hex; // validated #rgb or #rrggbb
    chip.setAttribute('aria-hidden', 'true');
    const hex = document.createElement('code');
    hex.textContent = c.hex;
    li.title = c.label ? `${c.label} ${c.hex}` : c.hex;
    li.append(chip, hex);
    swatches.append(li);
  }
  show('palette', card.palette.length > 0);

  const facts = $('facts');
  facts.replaceChildren();
  fact(facts, 'Headlines', card.head);
  fact(facts, 'Body', card.body);
  fact(facts, 'Sizes', card.sizes.length ? `${card.sizes.join(', ')} px` : null);
  fact(facts, 'Spacing grid', card.grid ? `${card.grid}px` : null);
  fact(facts, 'Radius', card.radius);
  fact(facts, 'Density', card.density);
  fact(facts, 'Closest taste', card.taste);
  show('facts', facts.childElementCount > 0);

  $('score-value').textContent = card.score === null ? '–' : String(Math.round(card.score));
  show('score', card.score !== null);

  show('state', false);
  show('card', true);
}

function render(state: DnaState, domain: string) {
  show('card', false);
  show('loading', state.kind === 'reading');
  switch (state.kind) {
    case 'reading':
      message(
        `Reading the taste of ${domain}.`,
        'We visit the home page and measure its colors, type and spacing. This takes about ten seconds.',
      );
      break;
    case 'ready':
      renderCard(state.card);
      break;
    case 'ready-link':
      message('The card is ready.', 'Open the full card to see its palette, type and rhythm.');
      break;
    case 'failed':
      message(`We could not read ${domain}.`, state.message);
      break;
    case 'busy':
      message('1press is reading a lot of sites right now.', 'Try again in a few minutes.', true);
      break;
    case 'slow':
      message(
        'This is taking longer than usual.',
        'Open the full card, or try again in a minute.',
        true,
      );
      break;
    case 'offline':
      message('We could not reach 1press.', 'Check your connection and try again.', true);
      break;
    case 'unsupported':
      message(
        '1press can only read public websites.',
        'Open a public site and press the button again.',
      );
      break;
  }
}

async function main() {
  const links0 = siteLinks(BASE, { domain: '', url: '' });
  for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-home]'))
    a.href = links0.home;

  const site = parseSite(await currentUrl());
  if (!site.ok) {
    document.body.dataset.state = 'unsupported';
    $('domain').textContent = 'Not a public website';
    show('actions', false);
    show('credit', false);
    message(
      '1press can only read public websites.',
      'Browser pages, local files and private addresses stay on your machine. Open a public site and press the button again.',
    );
    return;
  }

  const links = siteLinks(BASE, site);
  $('domain').textContent = site.domain;
  $('credit-domain').textContent = site.domain;
  $<HTMLAnchorElement>('save').href = links.save;
  $<HTMLAnchorElement>('full').href = links.card;

  let run = 0;
  const load = async () => {
    const mine = ++run;
    render({ kind: 'reading' }, site.domain);
    const state = await loadDna(links, {
      fetch: (u, init) => fetch(u, init),
      onUpdate: (s) => mine === run && render(s, site.domain),
      signal: {
        get aborted() {
          return mine !== run;
        },
      },
    });
    if (mine === run) {
      document.body.dataset.state = state.kind;
      render(state, site.domain);
    }
  };
  $('retry').addEventListener('click', () => void load());
  await load();
}

void main();
