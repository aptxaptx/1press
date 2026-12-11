/** Common source-provider adapter interface (CLAUDE.md section 45). */

export type MayStore = 'full' | 'thumbnail' | 'metadata';
export type ProviderKind = 'own' | 'open' | 'gallery';

export interface ProviderPolicy {
  slug: string;
  name: string;
  url: string;
  kind: ProviderKind;
  mayStore: MayStore;
  enabled: boolean;
  robotsStatus: 'allowed' | 'disallowed' | 'unknown' | 'review';
  termsStatus: 'allowed' | 'disallowed' | 'unknown' | 'review';
  trustScore: number;
}

export interface NormalizedItem {
  title: string;
  itemKind: string;
  platform?: string;
  screenType?: string;
  uiElements?: string[];
  flow?: string;
  style?: string[];
  colors?: string[];
  sourceUrl: string;
  license?: string;
  thumbnailKey?: string;
  perceptualHash?: string;
  qualityScore: number;
  openLicense: boolean;
  externalId?: string;
  metadata?: Record<string, unknown>;
}

export interface SourceAdapter {
  slug: string;
  discover(): Promise<string[]>;
  fetchMetadata(idOrUrl: string): Promise<Record<string, unknown>>;
  normalize(raw: Record<string, unknown>): NormalizedItem;
  link(item: NormalizedItem): string;
}

/** An adapter must not run unless policy says enabled and robots+terms are allowed. */
export function policyAllowsRun(policy: ProviderPolicy | null | undefined): boolean {
  if (!policy?.enabled) return false;
  if (policy.robotsStatus === 'disallowed' || policy.termsStatus === 'disallowed') return false;
  return policy.robotsStatus === 'allowed' && policy.termsStatus === 'allowed';
}
