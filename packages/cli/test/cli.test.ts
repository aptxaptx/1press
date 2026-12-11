import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { END, START } from '../src/claude-md.js';
import { VERSION } from '../src/version.js';
import { cli, tempDir } from './harness.js';
import { startMockApi, type MockApi } from './mock-api.js';

let api: MockApi;

beforeAll(async () => {
  api = await startMockApi();
});
afterAll(async () => {
  await api.close();
});
beforeEach(() => {
  api.requests.length = 0;
  api.state.pressPolls = 0;
  api.state.systemVersion = 3;
  api.use(null);
});

const ESC = '\u001b[';

describe('basics', () => {
  it('prints the version from package.json', async () => {
    const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
    expect(VERSION).toBe(pkg.version);
    const r = await cli(api.url, ['--version']);
    expect(r).toMatchObject({ code: 0, stdout: `${VERSION}\n` });
  });

  it('lists commands in --help and with no arguments', async () => {
    for (const argv of [['--help'], []]) {
      const r = await cli(api.url, argv);
      expect(r.code).toBe(0);
      for (const c of ['search', 'pull', 'pattern', 'check', 'press'])
        expect(r.stdout).toContain(`  ${c}`);
    }
  });

  it('has help for every command', async () => {
    for (const c of ['search', 'pull', 'pattern', 'check', 'press']) {
      const r = await cli(api.url, [c, '--help']);
      expect(r.code).toBe(0);
      expect(r.stdout).toContain(`Usage: 1press ${c}`);
      expect(r.stdout).toContain('--key');
      const h = await cli(api.url, ['help', c]);
      expect(h.stdout).toBe(r.stdout);
    }
    expect(api.requests).toHaveLength(0);
  });

  it('rejects unknown commands and options with exit code 2', async () => {
    const a = await cli(api.url, ['serach', 'x']);
    expect(a.code).toBe(2);
    expect(a.stderr).toContain('Unknown command "serach"');
    const b = await cli(api.url, ['search', 'x', '--bogus']);
    expect(b.code).toBe(2);
    expect(b.stderr).toContain('--bogus');
    expect(b.stderr).toContain('1press search --help');
  });

  it('keeps the voice plain: no emoji in help', async () => {
    const r = await cli(api.url, ['--help']);
    expect(r.stdout).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

describe('auth and headers', () => {
  it('sends no authorization header without a key, and a 1press-cli user agent', async () => {
    const r = await cli(api.url, ['search', 'pricing']);
    expect(r.code).toBe(0);
    const req = api.requests[0];
    expect(req?.headers.authorization).toBeUndefined();
    expect(req?.headers['user-agent']).toMatch(new RegExp(`^1press-cli/${VERSION} `));
  });

  it('sends the key from ONEPRESS_API_KEY as a bearer token', async () => {
    await cli(api.url, ['search', 'pricing'], { env: { ONEPRESS_API_KEY: '1p_abc_def' } });
    expect(api.requests[0]?.headers.authorization).toBe('Bearer 1p_abc_def');
  });

  it('lets --key override the environment and --api override the base URL', async () => {
    await cli(
      'http://127.0.0.1:1',
      ['search', 'pricing', '--key', '1p_flag_x', '--api', `${api.url}/`],
      {
        env: { ONEPRESS_API_KEY: '1p_env_y' },
      },
    );
    expect(api.requests[0]?.headers.authorization).toBe('Bearer 1p_flag_x');
    expect(api.requests[0]?.path).toBe('/v1/search');
  });
});

describe('search', () => {
  it('lists screens with credit lines and pattern hints', async () => {
    const r = await cli(api.url, ['search', 'dark', 'pricing', 'page', '--limit', '5']);
    expect(r.code).toBe(0);
    expect(api.requests[0]?.query.get('q')).toBe('dark pricing page');
    expect(api.requests[0]?.query.get('limit')).toBe('5');
    expect(r.stdout).toContain('Linear pricing  Linear · pricing page · web · dark');
    expect(r.stdout).toContain('https://1press.com/screens/s1');
    expect(r.stdout).toContain('Prompt: npx 1press pattern linear-pricing');
    expect(r.stdout).toContain('Linear (linear.app), auto-captured by 1press');
    expect(r.stdout).toContain('Stripe (stripe.com), auto-captured by 1press');
    expect(r.stdout).toContain('checkout  Stripe · web · light');
    expect(r.stdout).toContain('2 of 42 screens.');
    expect(r.stdout).not.toContain(ESC);
  });

  it('searches patterns and systems', async () => {
    const p = await cli(api.url, ['search', 'pricing', '--type', 'patterns']);
    expect(api.requests[0]?.path).toBe('/v1/patterns');
    expect(p.stdout).toContain('Pricing with a yearly toggle  Linear · pricing page');
    expect(p.stdout).toContain('One primary action, calm hierarchy.');
    expect(p.stdout).toContain('auto-captured by 1press');

    const s = await cli(api.url, ['search', 'linear', '-t', 'systems']);
    expect(api.requests[1]?.path).toBe('/v1/systems');
    expect(s.stdout).toContain('Linear-inspired v3');
    expect(s.stdout).toContain('Pull: npx 1press pull linear-inspired');
    expect(s.stdout).toContain('auto-captured by 1press');
  });

  it('prints raw JSON with --json', async () => {
    const r = await cli(api.url, ['search', 'pricing', '--json']);
    const body = JSON.parse(r.stdout);
    expect(body.total).toBe(42);
    expect(body.items[0].credit.text).toContain('1press');
  });

  it('says so when nothing matches', async () => {
    const r = await cli(api.url, ['search', 'nothing']);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('No screens found for "nothing"');
  });

  it('checks its arguments before calling the API', async () => {
    expect((await cli(api.url, ['search'])).code).toBe(2);
    expect((await cli(api.url, ['search', 'x', '--type', 'flows'])).stderr).toContain(
      '--type must be',
    );
    expect((await cli(api.url, ['search', 'x', '--limit', '0'])).code).toBe(2);
    expect(api.requests).toHaveLength(0);
  });
});

describe('pull', () => {
  it('writes tokens.css with its credit line and creates CLAUDE.md', async () => {
    const dir = await tempDir();
    const r = await cli(api.url, ['pull', 'linear-inspired'], { cwd: dir });
    expect(r.code).toBe(0);
    const css = await readFile(join(dir, 'tokens.css'), 'utf8');
    expect(css).toContain(
      '/* Linear-inspired v3 from 1press: https://1press.com/s/linear-inspired',
    );
    expect(css).toContain('--color-accent: #5e6ad2;');
    const md = await readFile(join(dir, 'CLAUDE.md'), 'utf8');
    expect(md.startsWith(`${START}\n## Design system: Linear-inspired (v3)`)).toBe(true);
    expect(md).toContain('From 1press: https://1press.com/s/linear-inspired');
    expect(md.endsWith(`${END}\n`)).toBe(true);
    expect(r.stdout).toContain('Pulled Linear-inspired v3 from 1press.');
    expect(r.stdout).toContain('wrote tokens.css');
    expect(r.stdout).toContain('CLAUDE.md: created with the 1press section');
    expect(r.stdout).toContain('Linear (linear.app), auto-captured by 1press');
    expect(api.requests.map((q) => q.query.get('format'))).toEqual(['css', 'claude-md']);
    expect(api.requests.every((q) => q.headers.authorization === undefined)).toBe(true);
  });

  it('is idempotent and keeps the rest of an existing CLAUDE.md', async () => {
    const dir = await tempDir();
    const mine = '# My app\n\nAlways run the tests.\n';
    await writeFile(join(dir, 'CLAUDE.md'), mine);

    const first = await cli(api.url, ['pull', 'linear-inspired'], { cwd: dir });
    expect(first.stdout).toContain('1press section added at the end');
    const afterFirst = await readFile(join(dir, 'CLAUDE.md'), 'utf8');
    expect(afterFirst.startsWith(`${mine}\n${START}\n`)).toBe(true);

    const second = await cli(api.url, ['pull', 'linear-inspired'], { cwd: dir });
    expect(second.stdout).toContain('already up to date');
    expect(second.stdout).toContain('updated tokens.css');
    expect(await readFile(join(dir, 'CLAUDE.md'), 'utf8')).toBe(afterFirst);

    // A new version replaces the section in place; text after it stays.
    await writeFile(join(dir, 'CLAUDE.md'), `${afterFirst}\n## Notes after\nkeep\n`);
    api.state.systemVersion = 4;
    const third = await cli(api.url, ['pull', 'linear-inspired'], { cwd: dir });
    expect(third.stdout).toContain('1press section replaced');
    const md = await readFile(join(dir, 'CLAUDE.md'), 'utf8');
    expect(md.startsWith(`${mine}\n${START}\n## Design system: Linear-inspired (v4)`)).toBe(true);
    expect(md).not.toContain('(v3)');
    expect(md.endsWith(`${END}\n\n## Notes after\nkeep\n`)).toBe(true);
    expect(md.split(START)).toHaveLength(2);
  });

  it('writes into --dir in another format, and skips CLAUDE.md with --no-claude-md', async () => {
    const dir = await tempDir();
    const r = await cli(
      api.url,
      ['pull', 'linear-inspired', '--dir', 'web/theme', '--format', 'tailwind', '--no-claude-md'],
      { cwd: dir },
    );
    expect(r.code).toBe(0);
    const cfg = await readFile(join(dir, 'web/theme/tailwind.config.js'), 'utf8');
    expect(cfg).toContain('// Linear-inspired v3 from 1press');
    await expect(readFile(join(dir, 'web/theme/CLAUDE.md'), 'utf8')).rejects.toThrow();
    expect(r.stdout).toContain(join('web/theme', 'tailwind.config.js'));
    expect(api.requests).toHaveLength(1);
  });

  it('with --format claude-md only updates the CLAUDE.md section', async () => {
    const dir = await tempDir();
    await writeFile(join(dir, 'CLAUDE.md'), '# Keep\n');
    const r = await cli(api.url, ['pull', 'linear-inspired', '--format', 'claude-md'], {
      cwd: dir,
    });
    expect(r.code).toBe(0);
    const md = await readFile(join(dir, 'CLAUDE.md'), 'utf8');
    expect(md.startsWith(`# Keep\n\n${START}\n`)).toBe(true);
    expect(api.requests).toHaveLength(1);
  });

  it('adds a credit line if an export ever arrives without one', async () => {
    const dir = await tempDir();
    api.use((req) => ({
      body: {
        slug: 'bare',
        name: 'Bare',
        version: 1,
        format: req.query.get('format'),
        filename: req.query.get('format') === 'claude-md' ? 'CLAUDE.md' : 'tokens.css',
        content: ':root {}\n',
        url: 'https://1press.com/s/bare',
        credit: { text: 'by Ada' },
      },
    }));
    await cli(api.url, ['pull', 'bare'], { cwd: dir });
    const css = await readFile(join(dir, 'tokens.css'), 'utf8');
    expect(css.split('\n')[0]).toBe(
      '/* Bare v1 from 1press: https://1press.com/s/bare (by Ada) */',
    );
    const md = await readFile(join(dir, 'CLAUDE.md'), 'utf8');
    expect(md).toContain('Bare v1 from 1press: https://1press.com/s/bare (by Ada)');
  });

  it('pulls the member system with --mine and a key', async () => {
    const dir = await tempDir();
    const r = await cli(api.url, ['pull', '--mine', '--no-claude-md'], {
      cwd: dir,
      env: { ONEPRESS_API_KEY: '1p_goodgood_secret' },
    });
    expect(r.code).toBe(0);
    expect(api.requests[0]?.path).toBe('/v1/me/system');
    expect(await readFile(join(dir, 'tokens.css'), 'utf8')).toContain('1press');
  });

  it('asks for a key for --mine without calling the API', async () => {
    const r = await cli(api.url, ['pull', '--mine'], { cwd: await tempDir() });
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('--mine needs an API key');
    expect(r.stderr).toContain('https://1press.com/me/keys');
    expect(api.requests).toHaveLength(0);
  });

  it('explains a rejected key', async () => {
    const dir = await tempDir();
    const r = await cli(api.url, ['pull', '--mine'], {
      cwd: dir,
      env: { ONEPRESS_API_KEY: '1p_bad_key' },
    });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('Your API key was not accepted');
  });

  it('reports an unknown system and writes nothing', async () => {
    const dir = await tempDir();
    const r = await cli(api.url, ['pull', 'nope'], { cwd: dir });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('Not found');
    await expect(readFile(join(dir, 'tokens.css'), 'utf8')).rejects.toThrow();
  });

  it('needs a system or --mine, not both', async () => {
    expect((await cli(api.url, ['pull'])).code).toBe(2);
    expect(
      (await cli(api.url, ['pull', 'x', '--mine'], { env: { ONEPRESS_API_KEY: 'k' } })).code,
    ).toBe(2);
    expect((await cli(api.url, ['pull', 'x', '--format', 'scss'])).stderr).toContain(
      '--format must be',
    );
  });
});

describe('pattern', () => {
  it('prints only the prompt to stdout', async () => {
    const r = await cli(api.url, ['pattern', 'linear-pricing']);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe(
      'Build a pricing page.\n\nFrom 1press: https://1press.com/p/linear-pricing\n',
    );
    expect(r.stderr).toBe('');
  });

  it('passes --tool through', async () => {
    const r = await cli(api.url, ['pattern', 'linear-pricing', '--tool', 'cursor']);
    expect(api.requests[0]?.query.get('tool')).toBe('cursor');
    expect(r.stdout).toContain('for cursor');
  });

  it('rejects an unknown tool and a missing slug', async () => {
    expect((await cli(api.url, ['pattern', 'x', '--tool', 'notepad'])).code).toBe(2);
    expect((await cli(api.url, ['pattern'])).code).toBe(2);
    expect(api.requests).toHaveLength(0);
  });

  it('prints the whole pattern with --json', async () => {
    const r = await cli(api.url, ['pattern', 'linear-pricing', '--json']);
    expect(JSON.parse(r.stdout).why[0].point).toBe('One primary action');
  });
});

describe('check', () => {
  const BAD = '<button style="outline:none">🚀 Launch</button>';

  it('checks a file: score, marks by severity, fix prompt', async () => {
    const dir = await tempDir();
    await writeFile(join(dir, 'page.html'), BAD);
    const r = await cli(api.url, ['check', 'page.html'], { cwd: dir });
    expect(r.code).toBe(0);
    expect(api.requests[0]?.body).toEqual({ code: BAD, filename: 'page.html', roast: false });
    expect(r.stdout).toContain('page.html  score 58/100  (basic checker)');
    const high = r.stdout.indexOf('High (1)');
    const medium = r.stdout.indexOf('Medium (1)');
    expect(high).toBeGreaterThan(-1);
    expect(medium).toBeGreaterThan(high);
    expect(r.stdout).toContain('  - No visible focus. Outline removed');
    expect(r.stdout).toContain('    Fix: Add a :focus-visible ring.');
    expect(r.stdout).toContain('    Learn: https://1press.com/learn/interaction/states');
    expect(r.stdout).toContain('Fix prompt\nImprove the design of this UI.');
    expect(r.stdout).toContain('1press taste standard');
  });

  it('reads stdin with - and when piped with no arguments', async () => {
    const a = await cli(api.url, ['check', '-'], { stdin: BAD });
    expect(a.code).toBe(0);
    expect(a.stdout).toContain('stdin  score 58/100');
    expect(api.requests[0]?.body).toMatchObject({ code: BAD });
    const b = await cli(api.url, ['check'], { stdin: '<p>Fine</p>' });
    expect(b.stdout).toContain('stdin  score 94/100');
    expect(b.stdout).toContain('No marks.');
  });

  it('asks for input on a terminal with nothing piped', async () => {
    const r = await cli(api.url, ['check']);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('pipe code in');
  });

  it('exits 1 below --min and 0 at or above it', async () => {
    const low = await cli(api.url, ['check', '-', '--min', '70'], { stdin: BAD });
    expect(low.code).toBe(1);
    expect(low.stdout).toContain('Below the minimum of 70.');
    const ok = await cli(api.url, ['check', '-', '--min', '58'], { stdin: BAD });
    expect(ok.code).toBe(0);
    expect((await cli(api.url, ['check', '-', '--min', 'high'], { stdin: BAD })).code).toBe(2);
  });

  it('adds the roast with --roast', async () => {
    const r = await cli(api.url, ['check', '-', '--roast'], { stdin: BAD });
    expect(api.requests[0]?.body).toMatchObject({ roast: true });
    expect(r.stdout).toContain('A rocket, really?');
    expect(r.stdout).toContain('The emoji is doing the heavy lifting.');
    expect(r.stdout).toContain('Fix: Use a real icon set.');
  });

  it('checks several files and fails --min if any is low', async () => {
    const dir = await tempDir();
    await writeFile(join(dir, 'a.tsx'), '<p>Fine</p>');
    await writeFile(join(dir, 'b.tsx'), BAD);
    const r = await cli(api.url, ['check', 'a.tsx', 'b.tsx', '--min', '60', '--json'], {
      cwd: dir,
    });
    expect(r.code).toBe(1);
    const body = JSON.parse(r.stdout);
    expect(body.map((x: { file: string; score: number }) => [x.file, x.score])).toEqual([
      ['a.tsx', 94],
      ['b.tsx', 58],
    ]);
  });

  it('reports missing and empty files before calling the API', async () => {
    const dir = await tempDir();
    await writeFile(join(dir, 'empty.css'), '  \n');
    await mkdir(join(dir, 'src'));
    expect((await cli(api.url, ['check', 'missing.tsx'], { cwd: dir })).stderr).toContain(
      'No file at missing.tsx',
    );
    expect((await cli(api.url, ['check', 'empty.css'], { cwd: dir })).stderr).toContain('empty');
    expect((await cli(api.url, ['check', 'src'], { cwd: dir })).stderr).toContain('is a folder');
    expect(api.requests).toHaveLength(0);
  });
});

describe('press', () => {
  it('starts a press, polls until done, prints score, marks, prompt and result URL', async () => {
    const r = await cli(api.url, ['press', 'https://example.com', '--taste', 'linear']);
    expect(r.code).toBe(0);
    expect(api.requests[0]).toMatchObject({ method: 'POST', path: '/v1/press' });
    expect(api.requests[0]?.body).toEqual({
      url: 'https://example.com',
      taste: 'linear',
      wait: 20,
    });
    expect(api.requests.slice(1).every((q) => q.path === '/v1/press/press-1')).toBe(true);
    expect(r.stderr).toContain('Pressing https://example.com in the taste of linear...');
    expect(r.stdout).toContain('https://example.com  score 61/100  taste: linear');
    expect(r.stdout).toContain('High (1)');
    expect(r.stdout).toContain('Fix: Use 4 sizes.');
    expect(r.stdout).toContain('Prompt\nMake the app match Linear.');
    expect(r.stdout).toContain('Result: https://1press.com/r/press-1');
    expect(r.stdout).toContain('inspired by the chosen taste');
  });

  it('gives up after --wait with the result URL', async () => {
    const r = await cli(api.url, ['press', 'https://slow.example.com', '--wait', '10']);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain(
      'Still pressing after 10 seconds. Follow it at https://1press.com/r/press-slow',
    );
    // 10 s at one poll every 2 s.
    expect(api.requests.filter((q) => q.method === 'GET')).toHaveLength(5);
  });

  it('reports a failed press', async () => {
    const r = await cli(api.url, ['press', 'https://fail.example.com']);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('The press failed. Could not load the page.');
  });

  it('needs one full public link', async () => {
    expect((await cli(api.url, ['press'])).code).toBe(2);
    expect((await cli(api.url, ['press', 'example.com'])).stderr).toContain('http://');
    expect((await cli(api.url, ['press', 'https://a.com', '--wait', '1'])).code).toBe(2);
    expect(api.requests).toHaveLength(0);
  });

  it('shows the daily limit message from the API', async () => {
    api.use(() => ({
      status: 400,
      body: {
        error: { code: 'bad_request', message: 'You have used the 3 free presses for today.' },
      },
    }));
    const r = await cli(api.url, ['press', 'https://example.com']);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('You have used the 3 free presses for today.');
  });
});

describe('errors', () => {
  it('explains when the API cannot be reached', async () => {
    const r = await cli('http://127.0.0.1:1', ['search', 'pricing']);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('Could not reach 1press at http://127.0.0.1:1');
    expect(r.stderr).toContain('ONEPRESS_API_URL');
  });

  it('gives the retry time on 429, and suggests a key when there is none', async () => {
    api.use(() => ({
      status: 429,
      headers: { 'retry-after': '12' },
      body: { error: { code: 'rate_limited', message: 'Slow down' } },
    }));
    const anon = await cli(api.url, ['search', 'pricing']);
    expect(anon.code).toBe(1);
    expect(anon.stderr).toContain('Too many requests. Try again in 12 seconds.');
    expect(anon.stderr).toContain('A free API key gives a higher limit');
    const keyed = await cli(api.url, ['search', 'pricing', '--key', '1p_x_y']);
    expect(keyed.stderr).not.toContain('A free API key');
  });

  it('explains a 401 for a bad key', async () => {
    api.use(() => ({
      status: 401,
      body: { error: { code: 'unauthorized', message: 'Invalid key' } },
    }));
    const r = await cli(api.url, ['search', 'pricing', '--key', '1p_bad_key']);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('Your API key was not accepted. Check ONEPRESS_API_KEY or --key');
  });

  it('handles server errors and non-JSON answers', async () => {
    api.use(() => ({ status: 502, body: 'oops' }));
    expect((await cli(api.url, ['search', 'x'])).stderr).toContain(
      '1press had a problem (HTTP 502)',
    );
    api.use(() => ({ status: 200, body: undefined }));
    expect((await cli(api.url, ['search', 'x'])).stderr).toContain('Unexpected answer');
  });
});

describe('color', () => {
  it('uses color on a TTY', async () => {
    const r = await cli(api.url, ['search', 'pricing'], { tty: true });
    expect(r.stdout).toContain(ESC);
  });

  it('drops color with NO_COLOR or --no-color', async () => {
    const a = await cli(api.url, ['search', 'pricing'], { tty: true, env: { NO_COLOR: '1' } });
    expect(a.stdout).not.toContain(ESC);
    const b = await cli(api.url, ['search', 'pricing', '--no-color'], { tty: true });
    expect(b.stdout).not.toContain(ESC);
  });
});
