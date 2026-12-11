import type { SourceAdapter } from './types.ts';

/** Policy-gated gallery stub: never fetches or stores images. */
export function galleryStub(slug: string, site: string): SourceAdapter {
  return {
    slug,
    async discover() {
      return [];
    },
    async fetchMetadata() {
      return { site, note: 'metadata-only deep links; adapter inactive until policy allows' };
    },
    normalize(raw) {
      return {
        title: String(raw.title ?? slug),
        itemKind: 'screen',
        sourceUrl: String(raw.url ?? site),
        openLicense: false,
        qualityScore: 0,
        metadata: { deepLinkOnly: true },
      };
    },
    link(item) {
      return item.sourceUrl;
    },
  };
}
