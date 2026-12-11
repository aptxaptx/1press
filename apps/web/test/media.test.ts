import { describe, expect, it } from 'vitest';
import { resolveMediaPath, mediaUrl } from '../lib/media';

describe('media paths', () => {
  const root = '/srv/storage';
  it('resolves a normal key', () => {
    expect(resolveMediaPath(['screens', 'linear', 'abc', '1440-light-full.webp'], root)).toBe(
      '/srv/storage/screens/linear/abc/1440-light-full.webp',
    );
  });
  it('refuses traversal and odd segments', () => {
    expect(resolveMediaPath(['..', 'etc', 'passwd.png'], root)).toBeNull();
    expect(resolveMediaPath(['a', '', 'b.png'], root)).toBeNull();
    expect(resolveMediaPath(['a\\..\\b.png'], root)).toBeNull();
  });
  it('refuses unknown types', () => {
    expect(resolveMediaPath(['secrets.env'], root)).toBeNull();
  });
  it('builds local urls without R2', () => {
    expect(mediaUrl('screens/x.webp')).toBe('/media/screens/x.webp');
  });
});

describe('private media', () => {
  it('never serves Press my app uploads', () => {
    expect(resolveMediaPath(['press', 'uploads', 'abc.png'], '/tmp/storage')).toBeNull();
    expect(resolveMediaPath(['press', 'thumbs', 'abc.png'], '/tmp/storage')).not.toBeNull();
  });
});
