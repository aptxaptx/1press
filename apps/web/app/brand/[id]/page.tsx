import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EXPORT_FORMATS } from '@1press/community';
import { brandById, pickOptions } from '@/lib/community/brand';
import { asViewer } from '@/lib/community/db';
import { requireUser } from '@/lib/community/session';
import { BrandBuilder } from './BrandBuilder';

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = {
  title: 'Brand builder',
  robots: { index: false, follow: false },
};

export default async function BrandPage({ params }: Props) {
  const { id } = await params;
  const user = await requireUser(`/brand/${id}`);
  // brands_own RLS: another member's brand reads as missing, so it 404s like an unknown id.
  const data = await asViewer(user, async (sql) => {
    const [row, options] = await Promise.all([brandById(sql, id, user.id), pickOptions(sql)]);
    if (!row) return null;
    // Keep earlier picks visible even when they fall outside the first page of options.
    const missing = row.pickIds.filter((p) => !options.some((o) => o.id === p));
    return {
      row,
      options: missing.length ? [...options, ...(await pickOptions(sql, missing))] : options,
    };
  });
  if (!data) notFound();
  const { row, options } = data;
  return (
    <BrandBuilder
      initial={row}
      options={options}
      formats={EXPORT_FORMATS.map((f) => ({ id: f.id, label: f.label }))}
    />
  );
}
