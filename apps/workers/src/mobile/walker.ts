import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

/**
 * Mobile capture (P4-08, section 21 step 3). A driver wraps the iOS Simulator (xcrun simctl +
 * accessibility tree) or the Android Emulator (adb + uiautomator). The walker is driver-agnostic:
 * it steps through onboarding by tapping forward-moving buttons, then visits each main tab,
 * screenshotting every distinct screen. Never signs in to accounts we don't own (section 21).
 */

export interface UiNode {
  role: 'button' | 'tab' | 'text' | 'input' | 'image' | 'other';
  label: string;
  /** Center point in device pixels. */
  x: number;
  y: number;
  selected?: boolean;
  children?: UiNode[];
}

export interface MobileDriver {
  readonly platform: 'ios' | 'android';
  launch(appId: string): Promise<void>;
  tree(): Promise<UiNode>;
  screenshot(): Promise<Buffer>;
  tap(node: UiNode): Promise<void>;
  back(): Promise<void>;
  close(): Promise<void>;
}

export interface MobileShot {
  step: number;
  phase: 'onboarding' | 'tab';
  label: string;
  image: Buffer;
  hash: string;
}

const FORWARD =
  /^(continue|next|get started|start|skip|not now|maybe later|allow|ok|got it|done|let'?s go|i agree|accept)$/i;
/** Never tap anything that would sign in, pay or post. */
const FORBIDDEN =
  /(sign ?in|log ?in|sign ?up|create account|subscribe|buy|purchase|pay|start trial|try free|post|send|delete)/i;

export function flatten(n: UiNode): UiNode[] {
  return [n, ...(n.children ?? []).flatMap(flatten)];
}

/** Stable fingerprint of a screen from its visible labels and roles (ignores coordinates). */
export function screenHash(root: UiNode): string {
  const sig = flatten(root)
    .filter((n) => n.label)
    .map((n) => `${n.role}:${n.label.trim().toLowerCase()}`)
    .join('|');
  return createHash('sha1').update(sig).digest('hex').slice(0, 16);
}

export function forwardButton(root: UiNode): UiNode | null {
  const buttons = flatten(root).filter(
    (n) => n.role === 'button' && FORWARD.test(n.label.trim()) && !FORBIDDEN.test(n.label),
  );
  // "Skip" last: we prefer seeing each onboarding step.
  return buttons.find((b) => !/^skip$/i.test(b.label.trim())) ?? buttons[0] ?? null;
}

export function tabs(root: UiNode): UiNode[] {
  return flatten(root).filter((n) => n.role === 'tab' && !FORBIDDEN.test(n.label));
}

export async function walkApp(
  driver: MobileDriver,
  appId: string,
  opts: { maxOnboarding?: number; maxTabs?: number } = {},
): Promise<MobileShot[]> {
  const shots: MobileShot[] = [];
  const seen = new Set<string>();
  let step = 0;
  const snap = async (phase: MobileShot['phase'], label: string) => {
    const t = await driver.tree();
    const hash = screenHash(t);
    if (seen.has(hash)) return t;
    seen.add(hash);
    shots.push({ step: step++, phase, label, image: await driver.screenshot(), hash });
    return t;
  };

  await driver.launch(appId);
  let tree = await snap('onboarding', 'launch');
  for (let i = 0; i < (opts.maxOnboarding ?? 8); i++) {
    if (tabs(tree).length >= 2) break;
    const btn = forwardButton(tree);
    if (!btn) break;
    await driver.tap(btn);
    const before = seen.size;
    tree = await snap('onboarding', btn.label);
    if (seen.size === before && !forwardButton(tree)) break;
  }
  for (const tab of tabs(tree).slice(0, opts.maxTabs ?? 5)) {
    await driver.tap(tab);
    await snap('tab', tab.label);
  }
  await driver.close();
  return shots;
}

const run = promisify(execFile);

/** Which simulators are usable on this machine; a reason when not (logged, never fatal). */
export async function mobileAvailability(): Promise<{
  ios: boolean;
  android: boolean;
  reason: string | null;
}> {
  const has = async (cmd: string, args: string[]) =>
    run(cmd, args, { timeout: 10_000 }).then(
      () => true,
      () => false,
    );
  const enabled = process.env.ONEPRESS_MOBILE_CAPTURE === '1';
  const [ios, android] = enabled
    ? await Promise.all([
        has('xcrun', ['simctl', 'list', 'devices', 'booted']),
        has('adb', ['devices']),
      ])
    : [false, false];
  const reason = !enabled
    ? 'mobile capture disabled (set ONEPRESS_MOBILE_CAPTURE=1 on the Mac mini, D-engine-07)'
    : !ios && !android
      ? 'no booted iOS Simulator and no adb on PATH'
      : null;
  return { ios, android, reason };
}
