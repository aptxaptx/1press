import Link from 'next/link';
import type { ReactNode } from 'react';
import { Container } from '@/components/page/Container';
import type { ToolMeta } from '../_lib/registry';
import s from './tools.module.css';
import { site } from '@/lib/site';

/** Server frame for one tool: breadcrumb, title, summary, then the client tool. */
export function ToolPage({ tool, children }: { tool: ToolMeta; children: ReactNode }) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Tools', item: `${site.url}/tools` },
      { '@type': 'ListItem', position: 2, name: tool.name, item: `${site.url}${tool.href}` },
    ],
  };
  return (
    <Container>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <header className={s.head}>
        <nav aria-label="Breadcrumb" className={s.crumbs}>
          <Link href="/tools">Tools</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{tool.name}</span>
        </nav>
        <h1 className={s.title}>{tool.name}</h1>
        <p className={s.summary}>{tool.summary}</p>
      </header>
      {children}
    </Container>
  );
}
