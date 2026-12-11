import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { MobileDriver, UiNode } from './walker';

const run = promisify(execFile);
const exec = async (cmd: string, args: string[]): Promise<Buffer> =>
  (await run(cmd, args, { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024, timeout: 60_000 }))
    .stdout;

/** Parse `uiautomator dump` XML into the walker's tree. */
export function parseUiautomator(xml: string): UiNode {
  const root: UiNode = { role: 'other', label: '', x: 0, y: 0, children: [] };
  for (const m of xml.matchAll(/<node ([^>]*?)\/?>/g)) {
    const attr = (k: string) => new RegExp(`\\b${k}="([^"]*)"`).exec(m[1]!)?.[1] ?? '';
    const bounds = /\[(\d+),(\d+)\]\[(\d+),(\d+)\]/.exec(attr('bounds'));
    if (!bounds) continue;
    const [x1, y1, x2, y2] = bounds.slice(1).map(Number) as [number, number, number, number];
    const label = (attr('text') || attr('content-desc'))
      .replace(/&amp;/g, '&')
      .replace(/&#39;|&apos;/g, "'")
      .trim();
    const cls = attr('class');
    const clickable = attr('clickable') === 'true';
    const role: UiNode['role'] = /tab|bottom_?navigation|navigation_?bar_?item/i.test(
      `${cls} ${attr('resource-id')}`,
    )
      ? 'tab'
      : /EditText/.test(cls)
        ? 'input'
        : clickable || /Button/.test(cls)
          ? 'button'
          : /ImageView/.test(cls)
            ? 'image'
            : label
              ? 'text'
              : 'other';
    if (!label && role === 'other') continue;
    root.children!.push({
      role,
      label,
      x: Math.round((x1 + x2) / 2),
      y: Math.round((y1 + y2) / 2),
      selected: attr('selected') === 'true',
    });
  }
  return root;
}

export class AndroidDriver implements MobileDriver {
  readonly platform = 'android' as const;
  private pkg = '';
  constructor(private serial?: string) {}
  private adb(args: string[]) {
    return exec('adb', [...(this.serial ? ['-s', this.serial] : []), ...args]);
  }
  async launch(appId: string) {
    this.pkg = appId;
    await this.adb(['shell', 'monkey', '-p', appId, '-c', 'android.intent.category.LAUNCHER', '1']);
    await new Promise((r) => setTimeout(r, 3000));
  }
  async tree() {
    const xml = (await this.adb(['exec-out', 'uiautomator', 'dump', '/dev/tty'])).toString('utf8');
    return parseUiautomator(xml);
  }
  screenshot() {
    return this.adb(['exec-out', 'screencap', '-p']);
  }
  async tap(n: UiNode) {
    await this.adb(['shell', 'input', 'tap', String(n.x), String(n.y)]);
    await new Promise((r) => setTimeout(r, 1500));
  }
  async back() {
    await this.adb(['shell', 'input', 'keyevent', 'KEYCODE_BACK']);
  }
  async close() {
    if (this.pkg) await this.adb(['shell', 'am', 'force-stop', this.pkg]);
  }
}

interface IdbElement {
  type?: string;
  AXLabel?: string | null;
  AXValue?: string | null;
  role_description?: string;
  frame?: { x: number; y: number; width: number; height: number };
}

/** Parse `idb ui describe-all --json` output. */
export function parseIdb(json: string): UiNode {
  const items = JSON.parse(json) as IdbElement[];
  const children: UiNode[] = [];
  for (const e of items) {
    const label = (e.AXLabel ?? e.AXValue ?? '').trim();
    if (!label || !e.frame) continue;
    const t = `${e.type ?? ''} ${e.role_description ?? ''}`.toLowerCase();
    const role: UiNode['role'] = t.includes('tab')
      ? 'tab'
      : t.includes('button')
        ? 'button'
        : t.includes('text field')
          ? 'input'
          : t.includes('image')
            ? 'image'
            : 'text';
    children.push({
      role,
      label,
      x: Math.round(e.frame.x + e.frame.width / 2),
      y: Math.round(e.frame.y + e.frame.height / 2),
    });
  }
  return { role: 'other', label: '', x: 0, y: 0, children };
}

/** iOS Simulator through `idb` (simctl has no accessibility tree). Points, not pixels. */
export class IosSimDriver implements MobileDriver {
  readonly platform = 'ios' as const;
  private bundle = '';
  constructor(private udid = 'booted') {}
  async launch(appId: string) {
    this.bundle = appId;
    await exec('xcrun', ['simctl', 'launch', this.udid, appId]);
    await new Promise((r) => setTimeout(r, 3000));
  }
  async tree() {
    return parseIdb(
      (
        await exec('idb', [
          'ui',
          'describe-all',
          '--json',
          ...(this.udid === 'booted' ? [] : ['--udid', this.udid]),
        ])
      ).toString('utf8'),
    );
  }
  screenshot() {
    return exec('xcrun', ['simctl', 'io', this.udid, 'screenshot', '--type=png', '-']);
  }
  async tap(n: UiNode) {
    await exec('idb', [
      'ui',
      'tap',
      String(n.x),
      String(n.y),
      ...(this.udid === 'booted' ? [] : ['--udid', this.udid]),
    ]);
    await new Promise((r) => setTimeout(r, 1500));
  }
  async back() {
    // iOS has no system back; the walker only moves forward and through tabs.
  }
  async close() {
    if (this.bundle)
      await exec('xcrun', ['simctl', 'terminate', this.udid, this.bundle]).catch(() =>
        Buffer.alloc(0),
      );
  }
}
