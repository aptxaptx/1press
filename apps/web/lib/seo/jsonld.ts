/**
 * JSON-LD checks (P5-03). The rules are schema.org's required basics plus Google's minimum for
 * the types we use; FAQPage is allowed only where a real FAQ exists (none today).
 */
type Node = Record<string, unknown>;

export const ALLOWED_TYPES = new Set([
  'BreadcrumbList',
  'ListItem',
  'ImageObject',
  'CreativeWork',
  'Article',
  'Person',
  'Organization',
  'SoftwareApplication',
  'WebPage',
  'CollectionPage',
  'ItemList',
  'DefinedTerm',
  'DefinedTermSet',
]);

const REQUIRED: Record<string, string[]> = {
  BreadcrumbList: ['itemListElement'],
  ListItem: ['position'],
  ImageObject: ['contentUrl|url'],
  CreativeWork: ['name|headline'],
  Article: ['headline', 'datePublished|dateCreated'],
  Person: ['name'],
  Organization: ['name'],
  SoftwareApplication: ['name'],
  WebPage: ['name|headline'],
  CollectionPage: ['name', 'mainEntity'],
  ItemList: ['itemListElement'],
  DefinedTerm: ['name'],
  DefinedTermSet: ['name'],
};

const URL_KEYS = new Set(['url', 'item', 'contentUrl', 'thumbnailUrl', 'image', 'sameAs', '@id']);

/** Problems in one JSON-LD script's text; empty means valid. */
export function validateJsonLd(text: string, where = ''): string[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return [`${where}: not valid JSON`];
  }
  const out: string[] = [];
  const roots = Array.isArray(data) ? data : [data];
  for (const root of roots) {
    if (!root || typeof root !== 'object') {
      out.push(`${where}: root is not an object`);
      continue;
    }
    const ctx = (root as Node)['@context'];
    if (typeof ctx !== 'string' || !/^https?:\/\/schema\.org\/?$/.test(ctx))
      out.push(`${where}: @context must be https://schema.org`);
    walk(root as Node, `${where}`, out);
  }
  return out;
}

function walk(node: Node, path: string, out: string[]) {
  const type = node['@type'];
  // A node with only @type and @id is a reference to an entity described elsewhere.
  const reference =
    typeof node['@id'] === 'string' && Object.keys(node).every((k) => k === '@id' || k === '@type');
  if (typeof type === 'string' && !reference) {
    if (type === 'FAQPage') out.push(`${path}: FAQPage only where a real FAQ exists`);
    else if (!ALLOWED_TYPES.has(type)) out.push(`${path}: unexpected @type ${type}`);
    for (const req of REQUIRED[type] ?? []) {
      if (!req.split('|').some((k) => present(node[k])))
        out.push(`${path} ${type}: missing ${req.replace('|', ' or ')}`);
    }
    if (type === 'ListItem' && !present(node.item) && !present(node.name) && !present(node.url))
      out.push(`${path} ListItem: needs item, name or url`);
  }
  for (const [k, v] of Object.entries(node)) {
    if (URL_KEYS.has(k)) {
      for (const u of Array.isArray(v) ? v : [v])
        if (typeof u === 'string' && !/^https?:\/\//.test(u))
          out.push(`${path} ${String(type ?? '')}.${k}: URL must be absolute (${u})`);
    }
    if (v && typeof v === 'object') {
      for (const child of Array.isArray(v) ? v : [v])
        if (child && typeof child === 'object') walk(child as Node, `${path}>${k}`, out);
    }
  }
}

function present(v: unknown): boolean {
  if (v === undefined || v === null) return false;
  if (typeof v === 'string') return v.trim().length > 0;
  if (Array.isArray(v)) return v.length > 0;
  return true;
}
