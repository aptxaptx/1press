import { describe, expect, it } from 'vitest';
import {
  badgesFor,
  cleanLinks,
  crossedMilestones,
  FOUNDING_LIMIT,
  nextFoundingNumber,
  normalizeHandle,
  pullLine,
} from '../src/creators';
import { hashInviteCode, newInviteCode } from '../src/invites';

describe('founding badge cutoff', () => {
  it('numbers the first 100 creators and stops after', () => {
    expect(nextFoundingNumber(null)).toBe(1);
    expect(nextFoundingNumber(99)).toBe(100);
    expect(nextFoundingNumber(FOUNDING_LIMIT)).toBeNull();
    expect(nextFoundingNumber(150)).toBeNull();
  });
});

describe('milestones and badges', () => {
  it('detects crossed milestones', () => {
    expect(crossedMilestones(99, 100)).toEqual([100]);
    expect(crossedMilestones(50, 1200)).toEqual([100, 1000]);
    expect(crossedMilestones(100, 101)).toEqual([]);
  });
  it('shows the highest pull badge only', () => {
    expect(badgesFor(['founding'], 1500)).toEqual(['founding', 'pulled_1000']);
    expect(badgesFor(['unknown'], 5)).toEqual([]);
  });
  it('writes the pull line', () => {
    expect(pullLine(12400)).toBe('Pulled 12,400 times on 1press');
    expect(pullLine(1)).toBe('Pulled 1 time on 1press');
  });
});

describe('profile input', () => {
  it('normalizes handles', () => expect(normalizeHandle(' @Dennis ')).toBe('dennis'));
  it('keeps only http links', () => {
    expect(
      cleanLinks([
        { url: 'javascript:alert(1)' },
        { url: 'https://www.x.com/a' },
        { label: 'Site', url: 'http://a.dev' },
        'x',
      ]),
    ).toEqual([
      { label: 'x.com', url: 'https://www.x.com/a' },
      { label: 'Site', url: 'http://a.dev/' },
    ]);
  });
});

describe('invite codes', () => {
  it('are random and hash deterministically', () => {
    const a = newInviteCode();
    expect(a).toMatch(/^[A-Za-z0-9_-]{20}$/);
    expect(a).not.toBe(newInviteCode());
    expect(hashInviteCode('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
