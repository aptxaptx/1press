import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Tabs } from '@1press/ui';
import { EXPORT_FORMATS, creditLine, exportSystem, type ExportFile } from '@1press/community';
import k from '@/components/community/kit.module.css';
import { asViewer } from '@/lib/community/db';
import { currentUser } from '@/lib/community/session';
import { currentVersion, systemBySlug, toDesignSystem } from '@/lib/community/systems';
import { ExportActions } from './ExportActions';
import s from './export.module.css';

type Props = { params: Promise<{ slug: string }> };

const SHORT: Record<string, string> = {
  css: 'CSS',
  dtcg: 'W3C tokens',
  tailwind: 'Tailwind',
  shadcn: 'shadcn',
  'react-native': 'React Native',
  figma: 'Figma',
  'claude-md': 'CLAUDE.md',
  cursorrules: '.cursorrules',
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const viewer = await currentUser();
  const row = await asViewer(viewer, (sql) => systemBySlug(sql, slug));
  if (!row) return { title: 'Design system not found', robots: { index: false } };
  return {
    title: `Export ${row.name}: CSS, Tailwind, shadcn, CLAUDE.md`,
    description: `Export the ${row.name} design system as CSS variables, W3C design tokens, a Tailwind config, a shadcn theme, a React Native theme, Figma tokens, CLAUDE.md or .cursorrules.`,
    alternates: { canonical: `/s/${row.slug}/export` },
    ...(row.visibility === 'public' && row.status === 'published'
      ? {}
      : { robots: { index: false, follow: false } }),
  };
}

export default async function ExportPage({ params }: Props) {
  const { slug } = await params;
  const viewer = await currentUser();
  const data = await asViewer(viewer, async (sql) => {
    const row = await systemBySlug(sql, slug);
    if (!row) return null;
    return { row, version: await currentVersion(sql, row) };
  });
  if (!data) notFound();
  const { row, version } = data;
  if (!version) notFound();
  const system = toDesignSystem(row, version);
  const credit = creditLine(system);
  const files = EXPORT_FORMATS.map((f) => {
    try {
      return { format: f, file: exportSystem(system, f.id) as ExportFile, error: null };
    } catch (e) {
      return { format: f, file: null, error: (e as Error).message };
    }
  });

  return (
    <div className={k.page}>
      <header className={k.header}>
        <nav aria-label="Breadcrumb" className={s.crumbs}>
          <Link href="/systems">Systems</Link>
          <span aria-hidden="true">/</span>
          <Link href={`/s/${row.slug}`}>{row.name}</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Export</span>
        </nav>
        <h1 className={k.title}>Export {row.name}</h1>
        <p className={k.lede}>
          Version {version.version} in every format. Each file carries a credit line back to this
          system; keep it so your teammates can find the source.
        </p>
      </header>

      <p className={s.credit} data-testid="credit-line">
        <span className={s.creditLabel}>Credit line</span>
        {credit}
      </p>

      <Tabs
        label="Export format"
        tabs={files.map(({ format, file, error }) => ({
          value: format.id,
          label: SHORT[format.id] ?? format.label,
          content: (
            <div className={s.panel}>
              {file ? (
                <>
                  <p className={k.muted}>
                    {format.label} · <code>{file.filename}</code>
                  </p>
                  <ExportActions
                    systemId={row.id}
                    versionId={version.id}
                    body={file.body}
                    filename={file.filename}
                    href={`/s/${row.slug}/export/${format.id}`}
                  />
                  <pre
                    className={s.code}
                    tabIndex={0}
                    role="region"
                    aria-label={`${file.filename} preview`}
                  >
                    <code>{file.body}</code>
                  </pre>
                </>
              ) : (
                <p className={k.error}>This format could not be built: {error}</p>
              )}
            </div>
          ),
        }))}
      />
    </div>
  );
}
