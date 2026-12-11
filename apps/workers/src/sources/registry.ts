import type { ProviderPolicy, SourceAdapter } from './types.ts';
import { policyAllowsRun } from './types.ts';
import { shadcnAdapter } from './shadcn.ts';
import { galleryStub } from './gallery-stub.ts';

const adapters: Record<string, SourceAdapter> = {
  shadcn: shadcnAdapter,
  mobbin: galleryStub('mobbin', 'https://mobbin.com'),
  refero: galleryStub('refero', 'https://refero.design'),
  dribbble: galleryStub('dribbble', 'https://dribbble.com'),
};

export function getAdapter(slug: string): SourceAdapter | undefined {
  return adapters[slug];
}

export function listAdapterSlugs(): string[] {
  return Object.keys(adapters);
}

/** Run discover only when policy allows; otherwise throw. */
export async function runDiscover(policy: ProviderPolicy): Promise<string[]> {
  if (!policyAllowsRun(policy)) {
    throw new Error(`provider ${policy.slug} is not allowed to run (policy gate)`);
  }
  const adapter = getAdapter(policy.slug);
  if (!adapter) throw new Error(`no adapter registered for ${policy.slug}`);
  return adapter.discover();
}
