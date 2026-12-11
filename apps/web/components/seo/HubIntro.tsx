import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Markdown } from '@/components/community/Markdown';
import { asAnon } from '@/lib/community/db';
import { embeddedScreens } from '@/lib/community/weekly';
import { introPath, parseIntro, type IntroKind } from '@/lib/seo/intro';
import s from './HubIntro.module.css';

const ROOT = path.resolve(
  /*turbopackIgnore: true*/ process.env.HUB_INTRO_DIR ??
    path.join(process.cwd(), 'content', 'hubs'),
);

/** The curator's intro for a hub, or nothing (P5-08). */
export async function HubIntro({ kind, slug }: { kind: IntroKind; slug: string }) {
  const rel = introPath(kind, slug);
  if (!rel) return null;
  const text = await readFile(path.join(ROOT, rel), 'utf8').catch(() => null);
  const intro = text ? parseIntro(text) : null;
  if (!intro) return null;
  const screens = await asAnon((sql) => embeddedScreens(sql, intro.screenIds));
  return (
    <section className={s.intro} aria-label="Curator's introduction" data-testid="hub-intro">
      <Markdown blocks={intro.blocks} screens={screens} />
      {intro.author ? <p className={s.by}>Written by {intro.author}, 1press curator</p> : null}
    </section>
  );
}
