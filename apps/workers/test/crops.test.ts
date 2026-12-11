import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import type { PageSample } from '@1press/taste';
import { findCrops, overlap, toImageBox } from '../src/crops/crops';
import type { OutlineNode } from '../src/types';

const node = (
  tag: string,
  box: OutlineNode['box'],
  children: OutlineNode[] = [],
  text = '',
  role: string | null = null,
): OutlineNode => ({ tag, role, text, box, children });
const sample = { viewport: { width: 1440, height: 900 } } as PageSample;

describe('crop math', () => {
  it('scales, pads and clamps boxes', () => {
    expect(toImageBox({ x: 100, y: 50, w: 200, h: 100 }, 2, { width: 2880, height: 4000 })).toEqual(
      { x: 184, y: 84, w: 432, h: 232 },
    );
    expect(toImageBox({ x: 0, y: 0, w: 1440, h: 64 }, 1, { width: 1440, height: 900 })).toEqual({
      x: 0,
      y: 0,
      w: 1440,
      h: 72,
    });
    expect(
      toImageBox({ x: 1400, y: 880, w: 200, h: 200 }, 1, { width: 1440, height: 900 }),
    ).toEqual({ x: 1392, y: 872, w: 48, h: 28 });
    expect(toImageBox({ x: 10, y: 10, w: 10, h: 10 }, 1, { width: 100, height: 100 })).toBeNull();
  });
  it('measures overlap against the smaller box', () => {
    expect(overlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 0, w: 10, h: 10 })).toBe(0.5);
    expect(overlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 0, w: 10, h: 10 })).toBe(0);
  });
});

describe('findCrops', () => {
  const plans = node('div', { x: 80, y: 300, w: 1280, h: 500 }, [
    node('div', { x: 80, y: 300, w: 400, h: 500 }, [], 'Free $0 per month'),
    node('div', { x: 520, y: 300, w: 400, h: 500 }, [], 'Pro $10 per month'),
    node('div', { x: 960, y: 300, w: 400, h: 500 }, [], 'Team $20 per month'),
  ]);
  const outline = node('body', { x: 0, y: 0, w: 1440, h: 3000 }, [
    node('nav', { x: 0, y: 0, w: 1440, h: 64 }),
    node('header', { x: 0, y: 0, w: 1440, h: 64 }, [], '', 'navigation'),
    plans,
    node('div', { x: 80, y: 900, w: 600, h: 48 }, [], '', 'tablist'),
    node('footer', { x: 0, y: 2700, w: 1440, h: 300 }),
    node('form', { x: 10, y: 10, w: 20, h: 10 }),
  ]);
  it('finds navbar, plan cards, tabs and footer once each, skipping tiny and duplicate boxes', () => {
    const c = findCrops(outline, sample);
    expect(c.map((x) => x.elementType)).toEqual([
      'navbar',
      'tabs',
      'footer',
      'plan-card',
      'plan-card',
      'plan-card',
    ]);
  });
  it('ignores sibling groups without prices', () => {
    const noPrice = node('body', { x: 0, y: 0, w: 1440, h: 3000 }, [
      node(
        'div',
        plans.box,
        plans.children.map((c) => ({ ...c, text: 'Feature' })),
      ),
    ]);
    expect(findCrops(noPrice, sample)).toEqual([]);
  });
  it('produces boxes sharp can extract', async () => {
    const img = await sharp({
      create: { width: 1440, height: 3000, channels: 3, background: '#fff' },
    })
      .png()
      .toBuffer();
    for (const c of findCrops(outline, sample)) {
      const b = toImageBox(c.box, 1, { width: 1440, height: 3000 })!;
      const out = await sharp(img)
        .extract({ left: b.x, top: b.y, width: b.w, height: b.h })
        .toBuffer();
      expect(out.length).toBeGreaterThan(0);
    }
  });
});
