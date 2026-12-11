import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { estimateTokensFromImage } from '../src/mobile/tokens';
import {
  forwardButton,
  mobileAvailability,
  screenHash,
  walkApp,
  type MobileDriver,
  type UiNode,
} from '../src/mobile/walker';

const btn = (label: string): UiNode => ({ role: 'button', label, x: 10, y: 10 });
const tab = (label: string, selected = false): UiNode => ({
  role: 'tab',
  label,
  x: 10,
  y: 800,
  selected,
});
const screen = (title: string, kids: UiNode[]): UiNode => ({
  role: 'other',
  label: '',
  x: 0,
  y: 0,
  children: [{ role: 'text', label: title, x: 0, y: 0 }, ...kids],
});

/** A fake app: 3 onboarding screens, a sign-up wall we must not tap, then 3 tabs. */
class FakeDriver implements MobileDriver {
  readonly platform = 'ios' as const;
  state = 'welcome';
  taps: string[] = [];
  screens: Record<string, UiNode> = {
    welcome: screen('Welcome', [btn('Get started'), btn('Sign in')]),
    perms: screen('Notifications', [btn('Not now'), btn('Allow')]),
    goals: screen('Pick goals', [btn('Continue'), btn('Skip')]),
    home: screen('Home', [tab('Home', true), tab('Search'), tab('Profile'), btn('Subscribe')]),
    search: screen('Search', [tab('Home'), tab('Search', true), tab('Profile')]),
    profile: screen('Profile', [tab('Home'), tab('Search'), tab('Profile', true), btn('Log in')]),
  };
  next: Record<string, Record<string, string>> = {
    welcome: { 'Get started': 'perms' },
    perms: { 'Not now': 'goals', Allow: 'goals' },
    goals: { Continue: 'home', Skip: 'home' },
  };
  async launch() {}
  async tree() {
    return this.screens[this.state]!;
  }
  async screenshot() {
    return Buffer.from(this.state);
  }
  async tap(n: UiNode) {
    this.taps.push(n.label);
    if (n.role === 'tab') this.state = n.label.toLowerCase();
    else this.state = this.next[this.state]?.[n.label] ?? this.state;
  }
  async back() {}
  async close() {}
}

describe('mobile walker', () => {
  it('walks onboarding then tabs, never tapping sign in or pay', async () => {
    const d = new FakeDriver();
    const shots = await walkApp(d, 'com.acme');
    expect(shots.map((s) => s.image.toString())).toEqual([
      'welcome',
      'perms',
      'goals',
      'home',
      'search',
      'profile',
    ]);
    expect(d.taps.some((t) => /sign in|log in|subscribe/i.test(t))).toBe(false);
    expect(shots.filter((s) => s.phase === 'tab')).toHaveLength(2);
  });
  it('prefers forward buttons over skip', () => {
    expect(forwardButton(screen('x', [btn('Skip'), btn('Continue')]))?.label).toBe('Continue');
    expect(forwardButton(screen('x', [btn('Sign up')]))).toBeNull();
  });
  it('hashes screens by content, not position', () => {
    const a = screen('A', [btn('Next')]);
    const b = screen('A', [{ ...btn('Next'), x: 99 }]);
    expect(screenHash(a)).toBe(screenHash(b));
    expect(screenHash(a)).not.toBe(screenHash(screen('B', [btn('Next')])));
  });
  it('reports why mobile capture is unavailable', async () => {
    const prev = process.env.ONEPRESS_MOBILE_CAPTURE;
    delete process.env.ONEPRESS_MOBILE_CAPTURE;
    const r = await mobileAvailability();
    expect(r).toMatchObject({ ios: false, android: false });
    expect(r.reason).toMatch(/disabled/);
    if (prev) process.env.ONEPRESS_MOBILE_CAPTURE = prev;
  });
});

describe('pixel token estimate', () => {
  it('finds background, text and accent', async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="390" height="844"><rect width="100%" height="100%" fill="#f3f2fa"/><rect x="20" y="100" width="350" height="40" fill="#1c1b3a"/><rect x="20" y="700" width="350" height="56" rx="28" fill="#5b45e0"/></svg>`;
    const t = await estimateTokensFromImage(await sharp(Buffer.from(svg)).png().toBuffer());
    expect(t.background).toBe('#f3f2fa');
    expect(t.text).toBe('#1c1b3a');
    expect(t.accent).toBe('#5b45e0');
  });
});
