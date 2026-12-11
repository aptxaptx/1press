import type { NormalizedItem, SourceAdapter } from './types.ts';

/** Offline-friendly shadcn registry adapter. Live fetch can replace fixture later. */
const FIXTURE = [
  {
    name: 'button',
    title: 'Button',
    type: 'registry:ui',
    description: 'Displays a button or a component that looks like a button.',
  },
  {
    name: 'dialog',
    title: 'Dialog',
    type: 'registry:ui',
    description: 'A window overlaid on the primary window.',
  },
];

export const shadcnAdapter: SourceAdapter = {
  slug: 'shadcn',
  async discover() {
    return FIXTURE.map((x) => x.name);
  },
  async fetchMetadata(idOrUrl: string) {
    const name = idOrUrl.replace(/^.*\//, '');
    const row = FIXTURE.find((x) => x.name === name) ?? {
      name,
      title: name,
      type: 'registry:ui',
      description: '',
    };
    return row;
  },
  normalize(raw): NormalizedItem {
    const name = String(raw.name ?? 'component');
    return {
      title: String(raw.title ?? name),
      itemKind: 'component',
      platform: 'web',
      screenType: 'component',
      sourceUrl: `https://ui.shadcn.com/docs/components/${name}`,
      license: 'MIT',
      openLicense: true,
      qualityScore: 0.8,
      externalId: name,
      metadata: { description: raw.description, type: raw.type },
    };
  },
  link(item) {
    return item.sourceUrl;
  },
};
