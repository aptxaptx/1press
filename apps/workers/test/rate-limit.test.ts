import { describe, expect, it } from 'vitest';
import { HostRateLimiter } from '../src/net/rate-limit';

function fakeClock() {
  let t = 1_000;
  const sleeps: number[] = [];
  return {
    now: () => t,
    sleep: async (ms: number) => {
      sleeps.push(ms);
      t += ms;
    },
    advance: (ms: number) => {
      t += ms;
    },
    sleeps,
  };
}

describe('HostRateLimiter', () => {
  it('spaces requests to one host by the gap', async () => {
    const c = fakeClock();
    const l = new HostRateLimiter({ gapMs: 2000, now: c.now, sleep: c.sleep });
    expect(await l.wait('a.com')).toBe(0);
    expect(await l.wait('a.com')).toBe(2000);
    c.advance(500);
    expect(await l.wait('A.com')).toBe(1500);
    expect(c.sleeps).toEqual([2000, 1500]);
  });

  it('does not delay different hosts', async () => {
    const c = fakeClock();
    const l = new HostRateLimiter({ gapMs: 2000, now: c.now, sleep: c.sleep });
    await l.wait('a.com');
    expect(await l.wait('b.com')).toBe(0);
  });

  it('does not wait once the gap has passed', async () => {
    const c = fakeClock();
    const l = new HostRateLimiter({ gapMs: 2000, now: c.now, sleep: c.sleep });
    await l.wait('a.com');
    c.advance(5000);
    expect(await l.wait('a.com')).toBe(0);
  });

  it('queues concurrent callers in order', async () => {
    const c = fakeClock();
    const l = new HostRateLimiter({ gapMs: 1000, now: c.now, sleep: async () => {} });
    const waits = await Promise.all([l.wait('a.com'), l.wait('a.com'), l.wait('a.com')]);
    expect(waits).toEqual([0, 1000, 2000]);
  });

  it('honours a larger per-call minimum gap (crawl-delay)', async () => {
    const c = fakeClock();
    const l = new HostRateLimiter({ gapMs: 2000, now: c.now, sleep: c.sleep });
    await l.wait('a.com', 10_000);
    expect(await l.wait('a.com')).toBe(10_000);
  });
});
