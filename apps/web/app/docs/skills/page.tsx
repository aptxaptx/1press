import type { Metadata } from 'next';
import Link from 'next/link';
import { CodeBlock } from '@1press/ui';
import { CLIENTS, SKILL_ZIP } from '@1press/install';
import { Prose } from '@/components/page/Prose';

export const metadata: Metadata = {
  title: 'Agent Skill',
  description:
    'Install the 1press Agent Skill, use it with the MCP, and contribute improvements so every client gets better taste.',
  alternates: { canonical: '/docs/skills' },
};

export default function DocsSkillsPage() {
  return (
    <Prose
      title="1press Agent Skill"
      lede="Portable know-how for Claude, ChatGPT, Cursor, Codex, Gemini, Windsurf and friends. Teaches when to search, how to pull patterns, and how to keep credit — then points at the live MCP for data."
      updated="2026-12-11"
      sections={[
        {
          id: 'what',
          title: 'What it is',
          body: (
            <>
              <p>
                The Skill lives at <code>skills/1press/SKILL.md</code> in the{' '}
                <a href="https://github.com/aptxaptx/1press">open-source repo</a>. It does not ship
                screenshots. It ships judgment: query shape, tool order, taste rules, and how to
                improve itself.
              </p>
              <p>
                Download for upload-based clients:{' '}
                <a href={SKILL_ZIP}>
                  <code>1press.zip</code>
                </a>
                .
              </p>
            </>
          ),
        },
        {
          id: 'install',
          title: 'Install',
          body: (
            <>
              {CLIENTS.map((c) => (
                <div key={c.id} style={{ marginTop: 24 }}>
                  <h3>{c.label}</h3>
                  <CodeBlock code={c.skill} label={`${c.label} · Skill`} />
                </div>
              ))}
              <p>
                Always pair with the <Link href="/docs/mcp">MCP</Link>. The Skill decides; the MCP
                fetches.
              </p>
            </>
          ),
        },
        {
          id: 'use',
          title: 'How to use it',
          body: (
            <ol>
              <li>Ask for a concrete UI job (“rebuild pricing with a yearly toggle”).</li>
              <li>
                Let the agent call <code>search_patterns</code> / <code>get_pattern</code>.
              </li>
              <li>Confirm the credit line lands in the code or README.</li>
              <li>
                Finish with <code>check_taste</code> (or <code>npx 1press check</code>).
              </li>
            </ol>
          ),
        },
        {
          id: 'improve',
          title: 'Tutorial: improve the Skill',
          body: (
            <>
              <p>When the agent misses, capture the failure and patch the Skill in the repo.</p>
              <ol>
                <li>
                  Reproduce with and without 1press. Note the wrong tool choice or weak query.
                </li>
                <li>
                  Edit <code>skills/1press/SKILL.md</code> or add a short note under{' '}
                  <code>skills/1press/references/</code>.
                </li>
                <li>
                  Mirror the same files under <code>plugins/1press/skills/1press/</code>.
                </li>
                <li>
                  Add an eval fixture under <code>skills/1press/evals/</code> and update{' '}
                  <code>docs/skill/EVAL.md</code> if you change the frozen set.
                </li>
                <li>
                  Refresh the zip:{' '}
                  <code>
                    (cd skills &amp;&amp; zip -qr ../apps/web/public/skills/1press.zip 1press)
                  </code>
                </li>
                <li>
                  Open a PR. See{' '}
                  <Link href="https://github.com/aptxaptx/1press/blob/main/CONTRIBUTING.md">
                    CONTRIBUTING.md
                  </Link>
                  .
                </li>
              </ol>
              <CodeBlock
                label="Minimal PR shape"
                language="bash"
                code={`git clone https://github.com/aptxaptx/1press.git
cd 1press
# edit skills/1press/SKILL.md
cp -R skills/1press plugins/1press/skills/
(cd skills && zip -qr ../apps/web/public/skills/1press.zip 1press)
git checkout -b improve-skill-pricing-queries
git add skills plugins apps/web/public/skills
git commit -m "skill: clearer pricing-page query examples"
git push -u origin HEAD`}
              />
            </>
          ),
        },
        {
          id: 'legal',
          title: 'Legal',
          body: (
            <p>
              AGPL-3.0 for the Skill and app. Do not rehost closed gallery images inside the Skill.
              Deep-link and credit. Details in <Link href="/guidelines">guidelines</Link> and{' '}
              <Link href="/takedown">takedown</Link>.
            </p>
          ),
        },
      ]}
    />
  );
}
