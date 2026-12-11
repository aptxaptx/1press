import type { Metadata } from 'next';
import Link from 'next/link';
import k from '@/components/community/kit.module.css';
import s from './guidelines.module.css';

export const metadata: Metadata = {
  title: 'Community guidelines',
  description:
    'How 1press works as a community: the code of conduct, how credit works, how to dispute credit, and how featuring decisions are made.',
  alternates: { canonical: '/guidelines' },
};

const sections = [
  { id: 'conduct', title: 'Code of conduct' },
  { id: 'credit', title: 'Credit' },
  { id: 'credit-disputes', title: 'Credit disputes' },
  { id: 'featuring', title: 'Featuring decisions' },
  { id: 'moderation', title: 'Reports and moderation' },
];

export default function GuidelinesPage() {
  return (
    <div className={k.page}>
      <header className={k.header}>
        <h1 className={k.title}>Community guidelines</h1>
        <p className={k.lede}>
          1press is a library of other people&apos;s work. These rules keep it honest, generous with
          credit and kind to the people behind every screen.
        </p>
      </header>
      <div className={s.layout}>
        <nav aria-label="On this page" className={s.toc}>
          <ol>
            {sections.map((x) => (
              <li key={x.id}>
                <a href={`#${x.id}`}>{x.title}</a>
              </li>
            ))}
          </ol>
        </nav>
        <div className={s.body}>
          <section id="conduct" aria-labelledby="conduct-h">
            <h2 id="conduct-h">Code of conduct</h2>
            <p>Talk about designs, not people. Be honest about what does not work, and say why.</p>
            <ul>
              <li>
                Critique the work with reasons: hierarchy, contrast, copy, flow. &ldquo;This is
                ugly&rdquo; is not a reason.
              </li>
              <li>
                No harassment, slurs, personal attacks or pile-ons, here or about people you found
                here.
              </li>
              <li>No spam, self-promotion without substance, or links that hide where they go.</li>
              <li>
                Do not post private information, work under NDA, or screens from accounts you do not
                own.
              </li>
              <li>Roast mode is for designs. It is never about the people who made them.</li>
            </ul>
            <p>
              Curators hide comments that break these rules. Repeated or serious breaks end in a
              suspended account.
            </p>
          </section>

          <section id="credit" aria-labelledby="credit-h">
            <h2 id="credit-h">Credit</h2>
            <p>
              Every screen, pattern and design system on 1press names who made it, and every pull
              credits them.
            </p>
            <ul>
              <li>
                Screens captured by the Explorer credit the app and link to it, labelled
                &ldquo;auto-captured&rdquo;.
              </li>
              <li>
                Patterns and systems published by creators credit the creator on the page, in the
                MCP and in every export.
              </li>
              <li>
                Systems extracted from real apps are &ldquo;in the spirit of&rdquo; that app and
                never claim affiliation.
              </li>
              <li>
                Forks credit and link to the original. Remixing is welcome; removing credit is not.
              </li>
            </ul>
          </section>

          <section id="credit-disputes" aria-labelledby="disputes-h">
            <h2 id="disputes-h">Credit disputes</h2>
            <p>If your work is credited to someone else, or not credited at all, we fix it.</p>
            <ol>
              <li>
                <strong>Claim it.</strong> If you made an app or a pattern the Explorer captured,
                use <Link href="/claim">claim</Link> and verify your domain. Once a curator
                approves, pulls credit you.
              </li>
              <li>
                <strong>Report wrong credit.</strong> On any item, choose Report, then
                &ldquo;Missing or wrong credit&rdquo;, and tell us who made it. Links to a
                portfolio, a commit or a launch post help.
              </li>
              <li>
                <strong>Review.</strong> A curator reviews within 7 days, asks both sides for
                evidence when credit is contested, and decides. Pull counts move with the credit.
              </li>
              <li>
                <strong>Removal.</strong> If you want your work removed rather than credited, use
                the <Link href="/takedown">takedown form</Link>. Takedowns are handled within 48
                hours.
              </li>
            </ol>
          </section>

          <section id="featuring" aria-labelledby="featuring-h">
            <h2 id="featuring-h">Featuring decisions</h2>
            <p>
              Curators feature work that meets the <Link href="/standard">taste standard</Link>: an
              average of 4 or more on the curator rubric, with three annotated reasons it works.
              Popularity alone never features anything.
            </p>
            <p>
              Every feature, unfeature, approval and rejection is recorded in the public{' '}
              <Link href="/featuring-log">featuring log</Link>.
            </p>
          </section>

          <section id="moderation" aria-labelledby="moderation-h">
            <h2 id="moderation-h">Reports and moderation</h2>
            <p>
              Report a comment, screen, pattern or collection from its Report link. Reports go to
              curators, who resolve or dismiss each one and keep a note of why. Members can send up
              to 10 comments and 10 reports an hour.
            </p>
            <p>
              Questions about a decision? Write to{' '}
              <a href="mailto:hello@1press.com">hello@1press.com</a>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
