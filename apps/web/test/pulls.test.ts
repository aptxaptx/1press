import { describe, expect, it } from 'vitest';
import { parsePull, visitorHash } from '../lib/library/pulls';

const id = '3f1c2b9e-1d2a-4c3b-9a8e-123456789abc';

describe('pull logging input', () => {
  it('accepts a copy from a known tool', () => {
    expect(parsePull({ itemType: 'pattern', itemId: id.toUpperCase(), client: 'cursor' })).toEqual({
      itemType: 'pattern',
      itemId: id,
      source: 'copy',
      client: 'cursor',
    });
  });

  it('rejects unknown types, ids, sources and clients', () => {
    expect(parsePull(null)).toBeNull();
    expect(parsePull({ itemType: 'user', itemId: id })).toBeNull();
    expect(parsePull({ itemType: 'pattern', itemId: '1; drop table pulls' })).toBeNull();
    expect(parsePull({ itemType: 'pattern', itemId: id, source: 'mcp' })).toBeNull();
    expect(parsePull({ itemType: 'pattern', itemId: id, client: 'netscape' })).toBeNull();
  });

  it('hashes visitors per day without exposing the IP', () => {
    const a = visitorHash('1.2.3.4', 'ua', '2026-12-11', 'salt');
    expect(a).toHaveLength(32);
    expect(a).not.toContain('1.2.3.4');
    expect(visitorHash('1.2.3.4', 'ua', '2026-12-12', 'salt')).not.toBe(a);
    expect(visitorHash('1.2.3.4', 'ua', '2026-12-11', 'salt')).toBe(a);
  });
});
