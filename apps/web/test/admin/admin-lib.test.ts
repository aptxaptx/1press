import { describe, expect, it } from 'vitest';
import {
  fmtAge,
  fmtCents,
  fmtDate,
  fmtDateTime,
  fmtInt,
  fmtPct,
  fmtRatio,
  hoursSince,
} from '../../lib/admin/format';
import { isUuid, parseSkip } from '../../lib/admin/gold';

const a = '3f1c2b9e-1d2a-4c3b-9a8e-123456789abc';
const b = '4f1c2b9e-1d2a-4c3b-9a8e-123456789abc';

describe('admin format', () => {
  it('formats counts, money and shares', () => {
    expect(fmtInt(1234.6)).toBe('1,235');
    expect(fmtCents(1234)).toBe('$12.34');
    expect(fmtPct(1, 3)).toBe('33%');
    expect(fmtPct(5, 0)).toBe('0%');
    expect(fmtRatio(0.876)).toBe('88%');
  });

  it('formats ages in minutes, hours and days', () => {
    expect(fmtAge(0)).toBe('1 min');
    expect(fmtAge(0.5)).toBe('30 min');
    expect(fmtAge(5.4)).toBe('5 h');
    expect(fmtAge(72)).toBe('3 d');
  });

  it('formats dates in UTC and measures hours since', () => {
    const d = new Date('2026-12-11T09:30:00Z');
    expect(fmtDate(d)).toBe('2026-12-11');
    expect(fmtDateTime(d)).toBe('2026-12-11 09:30 UTC');
    expect(hoursSince(d, d.getTime() + 7_200_000)).toBe(2);
  });
});

describe('gold skip list', () => {
  it('accepts only uuids', () => {
    expect(isUuid(a)).toBe(true);
    expect(isUuid('nope')).toBe(false);
    expect(isUuid(`${a}x`)).toBe(false);
  });

  it('parses comma lists and arrays, drops junk, keeps the newest 30', () => {
    expect(parseSkip(undefined)).toEqual([]);
    expect(parseSkip(`${a}, junk ,${b}`)).toEqual([a, b]);
    expect(parseSkip([a, b])).toEqual([a, b]);
    expect(parseSkip(Array(40).fill(a).concat(b).join(','))).toHaveLength(30);
    expect(parseSkip(Array(40).fill(a).concat(b).join(',')).at(-1)).toBe(b);
  });
});
