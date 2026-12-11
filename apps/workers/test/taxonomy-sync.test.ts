import { taxonomyLeaves } from '@1press/db/taxonomy';
import { describe, expect, it } from 'vitest';
import { VOCAB, type VocabKind } from '../src/analyze/vocab';

// The engine tags with VOCAB; every tag must exist in the canonical taxonomy (packages/db).
describe('engine vocabulary matches the taxonomy', () => {
  for (const kind of Object.keys(VOCAB) as VocabKind[]) {
    it(kind, () => {
      const known = new Set(taxonomyLeaves(kind).map((t) => t.slug));
      expect(VOCAB[kind].map((t) => t.slug).filter((s) => !known.has(s))).toEqual([]);
    });
  }
});
