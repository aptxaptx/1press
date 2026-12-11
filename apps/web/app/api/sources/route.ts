import { NextResponse } from 'next/server';

/** Public adapter status for the sources lane (section 45). */
export async function GET() {
  const providers = [
    { slug: '1press', kind: 'own', enabled: true, mayStore: 'full' },
    { slug: 'shadcn', kind: 'open', enabled: true, mayStore: 'metadata' },
    { slug: 'mobbin', kind: 'gallery', enabled: false, mayStore: 'metadata' },
    { slug: 'refero', kind: 'gallery', enabled: false, mayStore: 'metadata' },
    { slug: 'dribbble', kind: 'gallery', enabled: false, mayStore: 'metadata' },
  ];
  return NextResponse.json({ providers, updatedAt: new Date().toISOString() });
}
