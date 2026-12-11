import { describe, expect, it } from 'vitest';
import { parseIdb, parseUiautomator } from '../src/mobile/drivers';
import { forwardButton, tabs } from '../src/mobile/walker';

const XML = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0">
<node index="0" text="" class="android.widget.FrameLayout" clickable="false" bounds="[0,0][1080,2400]">
<node index="0" text="Learn a language for free" class="android.widget.TextView" clickable="false" bounds="[60,400][1020,520]" />
<node index="1" text="Get started" class="android.widget.Button" clickable="true" bounds="[60,2000][1020,2140]" />
<node index="2" text="" content-desc="Home" resource-id="com.x:id/bottom_navigation_home" class="android.widget.FrameLayout" clickable="true" selected="true" bounds="[0,2260][360,2400]" />
<node index="3" text="I&apos;ve got an account" class="android.widget.Button" clickable="true" bounds="[60,2160][1020,2240]" />
</node></hierarchy>`;

describe('mobile drivers', () => {
  it('parses uiautomator dumps', () => {
    const t = parseUiautomator(XML);
    expect(t.children!.map((n) => [n.role, n.label])).toEqual([
      ['text', 'Learn a language for free'],
      ['button', 'Get started'],
      ['tab', 'Home'],
      ['button', "I've got an account"],
    ]);
    expect(t.children![1]).toMatchObject({ x: 540, y: 2070 });
    expect(forwardButton(t)?.label).toBe('Get started');
    expect(tabs(t)[0]!.selected).toBe(true);
  });
  it('parses idb describe-all output', () => {
    const t = parseIdb(
      JSON.stringify([
        { type: 'Button', AXLabel: 'Continue', frame: { x: 20, y: 700, width: 350, height: 50 } },
        {
          type: 'Button',
          role_description: 'tab',
          AXLabel: 'Library',
          frame: { x: 0, y: 800, width: 100, height: 44 },
        },
        { type: 'StaticText', AXLabel: null, frame: { x: 0, y: 0, width: 1, height: 1 } },
      ]),
    );
    expect(t.children).toEqual([
      { role: 'button', label: 'Continue', x: 195, y: 725 },
      { role: 'tab', label: 'Library', x: 50, y: 822 },
    ]);
  });
});
