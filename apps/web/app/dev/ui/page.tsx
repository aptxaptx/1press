import type { Metadata } from 'next';
import {
  Button,
  Card,
  CodeBlock,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  PressMascot,
  PressRoller,
  SearchField,
  Skeleton,
  Table,
  Tag,
  TagLink,
} from '@1press/ui';
import { Container } from '@/components/page/Container';
import { Interactive } from './Interactive';
import s from './page.module.css';

export const metadata: Metadata = { title: 'UI kit', robots: { index: false, follow: false } };

export default function UiKit() {
  return (
    <Container>
      <div className={s.page}>
        <h1 className={s.h1}>UI kit</h1>
        <p className={s.lede}>Every 1press primitive in every state, in the current theme.</p>

        <section className={s.section} aria-labelledby="buttons">
          <h2 id="buttons">Buttons</h2>
          <div className={s.row}>
            <Button variant="primary">Press my app</Button>
            <Button>Save</Button>
            <Button variant="ghost">Cancel</Button>
            <Button variant="primary" size="sm">
              Copy prompt
            </Button>
            <Button disabled>Disabled</Button>
          </div>
        </section>

        <section className={s.section} aria-labelledby="fields">
          <h2 id="fields">Fields</h2>
          <div className={s.grid}>
            <Input label="Email" placeholder="you@studio.com" hint="We send a magic link." />
            <Input label="App link" defaultValue="ftp://nope" error="Use an http or https link." />
            <SearchField label="Search the kit" shortcut={false} />
          </div>
        </section>

        <section className={s.section} aria-labelledby="tags">
          <h2 id="tags">Tags</h2>
          <div className={s.row}>
            <Tag>Pricing page</Tag>
            <Tag tone="accent">Featured</Tag>
            <Tag tone="success">Passes</Tag>
            <Tag tone="warning">Auto-captured</Tag>
            <Tag tone="danger">Fails contrast</Tag>
            <TagLink href="#tags">Linked tag</TagLink>
          </div>
        </section>

        <section className={s.section} aria-labelledby="cards">
          <h2 id="cards">Cards and skeletons</h2>
          <div className={s.grid}>
            <Card>
              <h3 className={s.h3}>Linear pricing</h3>
              <p className={s.muted}>One primary action, quiet hierarchy, yearly toggle.</p>
            </Card>
            <Card interactive>
              <Skeleton height={120} radius={10} />
              <div className={s.stack}>
                <Skeleton width="60%" />
                <Skeleton width="40%" />
              </div>
            </Card>
          </div>
        </section>

        <section className={s.section} aria-labelledby="code">
          <h2 id="code">Code block</h2>
          <CodeBlock
            label="tokens.css"
            code={`:root {\n  --accent: #5b45e0;\n  --radius-card: 16px;\n}`}
          />
        </section>

        <section className={s.section} aria-labelledby="table">
          <h2 id="table">Table</h2>
          <Table
            caption="Type scale"
            head={['Token', 'Size', 'Use']}
            rows={[
              ['--text-1', '14px', 'Labels, meta'],
              ['--text-2', '16px', 'Body'],
              ['--text-4', '28px', 'Section heads'],
            ]}
          />
        </section>

        <section className={s.section} aria-labelledby="interactive">
          <h2 id="interactive">Dialog, tabs, tooltip, menu, toast</h2>
          <Interactive />
        </section>

        <section className={s.section} aria-labelledby="art">
          <h2 id="art">Illustrations</h2>
          <div className={s.art}>
            <figure>
              <PressMascot title="The little press" />
              <figcaption>Mascot</figcaption>
            </figure>
            <figure>
              <PressRoller title="The roller" rolling />
              <figcaption>Roller</figcaption>
            </figure>
            <figure>
              <EmptyState title="Nothing here yet" />
              <figcaption>Empty</figcaption>
            </figure>
            <figure>
              <ErrorState title="Something broke" />
              <figcaption>Error</figcaption>
            </figure>
            <figure>
              <LoadingState title="Loading" />
              <figcaption>Loading</figcaption>
            </figure>
          </div>
        </section>
      </div>
    </Container>
  );
}
