import { describe, expect, it } from 'vitest';
import {
  buildThread,
  cleanCollection,
  cleanCommentBody,
  countThread,
  decodeCursor,
  encodeCursor,
  isCollectableType,
  isSocialItemType,
  itemHref,
  moveItem,
  parseReportReason,
  reportReasonText,
} from '../src/social';

const ID = '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e';

describe('items', () => {
  it('links each item type to its page', () => {
    expect(itemHref('pattern', ID, 'calm-pricing')).toBe('/p/calm-pricing');
    expect(itemHref('system', ID, 'linear-inspired')).toBe('/s/linear-inspired');
    expect(itemHref('screen', ID)).toBe(`/screens/${ID}`);
    expect(itemHref('flow', ID, 'onboarding')).toBe('/flows/onboarding');
    expect(itemHref('collection', ID)).toBe(`/collections/${ID}`);
    expect(itemHref('weekly', ID, '1-quiet')).toBe('/weekly/1-quiet');
  });

  it('knows which types are social and which are collectable', () => {
    expect(isSocialItemType('weekly')).toBe(true);
    expect(isSocialItemType('comment')).toBe(false);
    expect(isCollectableType('pattern')).toBe(true);
    expect(isCollectableType('collection')).toBe(false);
  });
});

describe('comments', () => {
  it('cleans bodies and rejects empty or long ones', () => {
    expect(cleanCommentBody('  hi\r\n\r\n\r\n\r\nthere ')).toEqual({
      ok: true,
      body: 'hi\n\nthere',
    });
    expect(cleanCommentBody('   ').ok).toBe(false);
    expect(cleanCommentBody(42).ok).toBe(false);
    expect(cleanCommentBody('x'.repeat(4001)).ok).toBe(false);
  });

  it('nests replies oldest first and lifts orphans to the top', () => {
    const t = (m: number) => new Date(Date.UTC(2026, 0, 1, 0, m)).toISOString();
    const rows = [
      { id: 'c', parentId: 'a', createdAt: t(3) },
      { id: 'a', parentId: null, createdAt: t(1) },
      { id: 'b', parentId: 'a', createdAt: t(2) },
      { id: 'd', parentId: 'gone', createdAt: t(4) },
      { id: 'e', parentId: 'b', createdAt: t(5) },
    ];
    const tree = buildThread(rows);
    expect(tree.map((n) => n.id)).toEqual(['a', 'd']);
    expect(tree[0]!.replies.map((n) => n.id)).toEqual(['b', 'c']);
    expect(tree[0]!.replies[0]!.replies[0]!.id).toBe('e');
    expect(tree[0]!.replies[0]!.replies[0]!.depth).toBe(2);
    expect(countThread(tree)).toBe(5);
  });

  it('caps depth for layout', () => {
    const rows = Array.from({ length: 7 }, (_, i) => ({
      id: `n${i}`,
      parentId: i ? `n${i - 1}` : null,
      createdAt: new Date(2026, 0, 1, 0, i),
    }));
    let node = buildThread(rows, 3)[0]!;
    while (node.replies[0]) node = node.replies[0];
    expect(node.depth).toBe(3);
  });
});

describe('reports', () => {
  it('needs a known reason and a note for "other"', () => {
    expect(reportReasonText('spam', '')).toEqual({ ok: true, text: 'spam' });
    expect(reportReasonText('credit', ' made by  @ana ')).toEqual({
      ok: true,
      text: 'credit: made by @ana',
    });
    expect(reportReasonText('other', '').ok).toBe(false);
    expect(reportReasonText('nope', 'x').ok).toBe(false);
    expect(reportReasonText('abuse', 'x'.repeat(1000)).ok).toBe(false);
  });

  it('parses stored reasons back for the queue', () => {
    expect(parseReportReason('credit: made by @ana')).toEqual({
      code: 'credit',
      label: 'Missing or wrong credit',
      note: 'made by @ana',
    });
    expect(parseReportReason('free text')).toEqual({
      code: null,
      label: 'Other',
      note: 'free text',
    });
  });
});

describe('feed cursor', () => {
  it('round-trips microsecond timestamps and ids', () => {
    const c = encodeCursor('2026-12-11T10:00:00.123456Z', ID);
    expect(decodeCursor(c)).toEqual({ at: '2026-12-11T10:00:00.123456Z', id: ID });
    expect(decodeCursor(encodeCursor(new Date('2026-01-01T00:00:00Z'), ID))?.at).toBe(
      '2026-01-01T00:00:00.000Z',
    );
  });

  it('rejects tampered or junk cursors', () => {
    expect(decodeCursor('not a cursor!')).toBeNull();
    expect(decodeCursor(Buffer.from(`yesterday|${ID}`).toString('base64url'))).toBeNull();
    expect(
      decodeCursor(Buffer.from('2026-01-01T00:00:00Z|1 or 1=1').toString('base64url')),
    ).toBeNull();
    expect(decodeCursor(undefined)).toBeNull();
  });
});

describe('collections', () => {
  it('cleans titles, descriptions and visibility', () => {
    expect(cleanCollection({ title: '  Calm   screens ', visibility: 'public' })).toEqual({
      ok: true,
      title: 'Calm screens',
      description: null,
      visibility: 'public',
    });
    expect(cleanCollection({ title: 'x', visibility: 'everyone' })).toMatchObject({
      visibility: 'private',
    });
    expect(cleanCollection({ title: '' }).ok).toBe(false);
    expect(cleanCollection({ title: 'x'.repeat(81) }).ok).toBe(false);
    expect(cleanCollection({ title: 'x', description: 'y'.repeat(281) }).ok).toBe(false);
  });

  it('moves one item and clamps the target', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveItem(['a', 'b', 'c'], 1, 99)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b'], 5, 0)).toEqual(['a', 'b']);
    const src = ['a', 'b'];
    moveItem(src, 0, 1);
    expect(src).toEqual(['a', 'b']);
  });
});
