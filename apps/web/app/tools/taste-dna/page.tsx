import type { Metadata } from 'next';
import Link from 'next/link';
import { ToolPage } from '../_components/ToolPage';
import { findTool } from '../_lib/registry';
import { DnaForm } from './DnaForm';
import c from './dna.module.css';

const tool = findTool('taste-dna')!;

export const metadata: Metadata = {
  title: 'Taste DNA: the colors, fonts and rhythm of any website',
  description:
    'Type any website and get its palette, typefaces, type scale, spacing rhythm and a one-line summary of its taste, as a card you can share.',
  alternates: { canonical: tool.href },
};

const EXAMPLES = ['stripe.com', 'linear.app', 'vercel.com', 'notion.so'];

export default function Page() {
  return (
    <ToolPage tool={tool}>
      <div className={c.layout}>
        <section className={c.card} aria-labelledby="dna-form-title">
          <h2 id="dna-form-title" className={c.cardTitle}>
            Read a website
          </h2>
          <DnaForm />
          <div className={c.examples}>
            <span className={c.examplesLabel}>Try</span>
            <ul className={c.exampleList}>
              {EXAMPLES.map((d) => (
                <li key={d}>
                  <Link href={`/dna/${d}`} className={c.example}>
                    {d}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className={c.about} aria-labelledby="dna-about-title">
          <h2 id="dna-about-title" className={c.aboutTitle}>
            What you get
          </h2>
          <ul className={c.points}>
            <li>
              The palette the site really uses, read from its computed styles, with each
              color&apos;s job.
            </li>
            <li>Its typefaces, type scale and weights.</li>
            <li>Its spacing rhythm, corner radius and shadows.</li>
            <li>A one-line summary of its taste, as a card sized for sharing.</li>
          </ul>
          <p className={c.note}>
            Only public pages are read. Every card credits the site it came from. To restyle your
            own app in a taste you like, use <Link href="/press">Press my app</Link>.
          </p>
        </section>
      </div>
    </ToolPage>
  );
}
