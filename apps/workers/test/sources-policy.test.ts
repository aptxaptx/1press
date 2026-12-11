import { describe, expect, it } from 'vitest';
import { policyAllowsRun, type ProviderPolicy } from '../src/sources/types.ts';
import { dedupeItems, rankScore } from '../src/sources/rank.ts';
import { runDiscover } from '../src/sources/registry.ts';
import { shadcnAdapter } from '../src/sources/shadcn.ts';

const allowed: ProviderPolicy = {
  slug: 'shadcn',
  name: 'shadcn/ui',
  url: 'https://ui.shadcn.com',
  kind: 'open',
  mayStore: 'metadata',
  enabled: true,
  robotsStatus: 'allowed',
  termsStatus: 'allowed',
  trustScore: 0.9,
};

const blocked: ProviderPolicy = {
  ...allowed,
  slug: 'mobbin',
  enabled: false,
  robotsStatus: 'review',
  termsStatus: 'review',
};

describe('sources policy gate', () => {
  it('refuses disabled galleries', () => {
    expect(policyAllowsRun(blocked)).toBe(false);
  });

  it('allows reviewed open sources', () => {
    expect(policyAllowsRun(allowed)).toBe(true);
  });

  it('runDiscover throws when policy blocks', async () => {
    await expect(runDiscover(blocked)).rejects.toThrow(/not allowed/);
  });

  it('shadcn adapter normalizes fixture components', async () => {
    const ids = await shadcnAdapter.discover();
    expect(ids.length).toBeGreaterThan(0);
    const raw = await shadcnAdapter.fetchMetadata(ids[0]!);
    const item = shadcnAdapter.normalize(raw);
    expect(item.openLicense).toBe(true);
    expect(item.sourceUrl).toMatch(/^https:\/\//);
  });

  it('dedupes by url and ranks with trust', () => {
    const a = shadcnAdapter.normalize({ name: 'button', title: 'Button' });
    const b = { ...a };
    expect(dedupeItems([a, b])).toHaveLength(1);
    expect(rankScore(a, allowed, 0)).toBeGreaterThan(0.5);
  });
});
