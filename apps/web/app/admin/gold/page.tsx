import type { Metadata } from 'next';
import Link from 'next/link';
import { requireStaff } from '@/lib/admin/access';
import { saveGoldLabel, skipGoldScreen } from '@/lib/admin/actions';
import { latestEvals } from '@/lib/admin/data';
import { fmtInt, fmtRatio } from '@/lib/admin/format';
import { GOLD_TARGET, goldProgress, labelVocab, nextGoldScreen, parseSkip } from '@/lib/admin/gold';
import { asViewer } from '@/lib/community/db';
import { EvalTable } from '../_components/EvalTable';
import { Empty } from '../_components/Kit';
import s from '../admin.module.css';

export const metadata: Metadata = {
  title: 'Gold labels · Admin · 1press',
  robots: { index: false, follow: false },
};

export default async function GoldPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireStaff('/admin/gold', ['curator', 'admin']);
  const skip = parseSkip((await searchParams).skip);
  const { vocab, screen, progress, evals } = await asViewer(user, async (sql) => ({
    vocab: await labelVocab(sql),
    screen: await nextGoldScreen(sql, skip),
    progress: await goldProgress(sql, user.id),
    evals: await latestEvals(sql, 3),
  }));
  const pct = Math.min(100, (progress.labeled / GOLD_TARGET) * 100);
  const knownTypes = new Set(vocab.screenTypes.map((t) => t.slug));
  const machineType =
    screen?.screen_type && knownTypes.has(screen.screen_type) ? screen.screen_type : '';
  const machineElements = new Set(screen?.ui_elements ?? []);
  const typeName = (slug: string | null) =>
    vocab.screenTypes.find((t) => t.slug === slug)?.name ?? slug ?? 'Untagged';
  const elementName = (slug: string) => vocab.uiElements.find((t) => t.slug === slug)?.name ?? slug;

  return (
    <div className={s.page}>
      <header className={s.header}>
        <div>
          <h1 className={s.title}>Gold labels</h1>
          <p className={s.lede}>
            Label what each screen really is. The gold set measures every tagging model change, so
            label what you see, not what the machine guessed.
          </p>
        </div>
        {user.role === 'admin' ? (
          <Link className={s.secondary} href="/admin">
            Back to admin
          </Link>
        ) : null}
      </header>

      <div className={s.progress}>
        <p className={s.progressText}>
          <span>
            <strong>{fmtInt(progress.labeled)}</strong> of {fmtInt(GOLD_TARGET)} screens labeled
            across {fmtInt(progress.types)} screen types
          </span>
          <span>
            You labeled <strong>{fmtInt(progress.mine)}</strong>
          </span>
        </p>
        <div
          className={s.meter}
          role="progressbar"
          aria-label="Gold set progress"
          aria-valuemin={0}
          aria-valuemax={GOLD_TARGET}
          aria-valuenow={progress.labeled}
        >
          <div className={s.meterFill} style={{ width: `${pct}%` }} />
        </div>
      </div>

      {screen ? (
        <div className={s.labeler}>
          <section className={`${s.panel} ${s.shotPanel}`} aria-labelledby="shot-h">
            <div className={s.meta}>
              <h2 id="shot-h" className={s.metaTitle}>
                {screen.app}
                {screen.title ? <span className={s.muted}> · {screen.title}</span> : null}
              </h2>
              {screen.page_url ? (
                <p>
                  <a href={screen.page_url} target="_blank" rel="noopener noreferrer">
                    {screen.page_url.replace(/^https?:\/\//, '')}
                  </a>
                </p>
              ) : null}
              <p className={s.muted}>
                Machine tags: {typeName(screen.screen_type)}, confidence{' '}
                {fmtRatio(screen.tag_confidence)}
              </p>
              {screen.ui_elements.length ? (
                <ul className={s.machine} aria-label="Machine UI elements">
                  {screen.ui_elements.map((e) => (
                    <li key={e}>{elementName(e)}</li>
                  ))}
                </ul>
              ) : null}
            </div>
            <div className={s.shotScroll} tabIndex={0} aria-label="Screenshot, scrollable">
              <img
                className={s.shot}
                src={screen.image_url}
                width={screen.width}
                height={screen.height}
                alt={`${screen.app} ${typeName(screen.screen_type).toLowerCase()} page, desktop capture`}
              />
            </div>
          </section>

          <section className={s.panel} aria-labelledby="form-h">
            <h2 id="form-h" className={s.h3}>
              Your label
            </h2>
            <form action={saveGoldLabel} className={s.form} key={screen.id}>
              <input type="hidden" name="screen_id" value={screen.id} />
              <input type="hidden" name="skip" value={skip.join(',')} />
              <div className={s.field}>
                <label htmlFor="gold-type">Screen type</label>
                <select
                  className={s.input}
                  id="gold-type"
                  name="screen_type"
                  required
                  defaultValue={machineType}
                >
                  <option value="" disabled>
                    Choose a screen type
                  </option>
                  {vocab.screenTypes.map((t) => (
                    <option key={t.slug} value={t.slug}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <fieldset className={s.fieldset}>
                <legend>UI elements on the screen</legend>
                <div className={s.checks}>
                  {vocab.uiElements.map((t) => (
                    <label key={t.slug} className={s.check}>
                      <input
                        type="checkbox"
                        name="ui_elements"
                        value={t.slug}
                        defaultChecked={machineElements.has(t.slug)}
                      />
                      {t.name}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className={s.field}>
                <label htmlFor="gold-note">Note (optional)</label>
                <textarea
                  className={s.input}
                  id="gold-note"
                  name="note"
                  maxLength={1000}
                  placeholder="Anything odd about this screen"
                />
              </div>
              <div className={s.formActions}>
                <button className={s.primary} type="submit">
                  Save and next
                </button>
                <button
                  className={s.secondary}
                  type="submit"
                  formAction={skipGoldScreen}
                  formNoValidate
                >
                  Skip
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : (
        <div className={`${s.panel} ${s.done}`}>
          <h2 className={s.h3}>Nothing left to label</h2>
          <p className={s.empty}>
            Every current desktop screen has a gold label{skip.length ? ' or was skipped' : ''}.
            {skip.length ? (
              <>
                {' '}
                <Link href="/admin/gold">Show skipped screens again</Link>
              </>
            ) : null}
          </p>
        </div>
      )}

      <section className={s.section} aria-labelledby="eval-h">
        <h2 id="eval-h" className={s.h2}>
          Latest tagging eval
        </h2>
        <p className={s.sectionLede}>
          Run the eval after a batch of labels: <code>pnpm --filter @1press/workers gold:eval</code>
        </p>
        <div className={s.panel}>
          {evals.length === 0 ? <Empty>No eval runs yet.</Empty> : <EvalTable evals={evals} />}
        </div>
      </section>
    </div>
  );
}
