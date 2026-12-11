/**
 * Per-host politeness limiter: at least `gapMs` between the starts of two requests to the
 * same host (D-22, default 2s). Slots are reserved synchronously, so concurrent callers queue
 * in call order. The clock and sleep are injectable for tests.
 */
import { config } from '../config';

export interface RateLimiterOptions {
  gapMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class HostRateLimiter {
  private readonly next = new Map<string, number>();
  private readonly gapMs: number;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(opts: RateLimiterOptions = {}) {
    this.gapMs = opts.gapMs ?? config.hostGapMs;
    this.now = opts.now ?? Date.now;
    this.sleep = opts.sleep ?? realSleep;
  }

  /** Waits until this host may be hit again, then reserves the slot. Returns the wait in ms. */
  async wait(host: string, minGapMs = 0): Promise<number> {
    const key = host.toLowerCase();
    const now = this.now();
    const at = Math.max(now, this.next.get(key) ?? 0);
    this.next.set(key, at + Math.max(this.gapMs, minGapMs));
    const delay = at - now;
    if (delay > 0) await this.sleep(delay);
    return delay;
  }

  reset(): void {
    this.next.clear();
  }
}

/** Shared limiter for the worker process. */
export const hostLimiter = new HostRateLimiter();
