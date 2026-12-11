import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import k from '@/components/community/kit.module.css';
import { isCreator, isCurator, requireUser } from '@/lib/community/session';
import s from '../patterns.module.css';
import { StudioTabs } from '../StudioTabs';

export const metadata: Metadata = { title: 'New pattern', robots: { index: false } };

type Props = { searchParams: Promise<{ error?: string }> };

export default async function NewPatternPage({ searchParams }: Props) {
  const user = await requireUser('/studio/new');
  if (!isCreator(user)) redirect('/studio');
  const { error } = await searchParams;
  return (
    <div className={k.page}>
      <header className={k.header}>
        <h1 className={k.title}>New pattern</h1>
        <p className={k.lede}>
          Start from a screenshot or a link. We suggest tokens and tags from it; you edit every
          value before review.
        </p>
      </header>
      <StudioTabs current="/studio" curator={isCurator(user)} />
      <form
        className={s.upload}
        action="/studio/upload"
        method="post"
        encType="multipart/form-data"
      >
        {error ? (
          <p className={k.error} role="alert">
            {error}
          </p>
        ) : null}
        <div className={k.field}>
          <label className={k.label} htmlFor="title">
            Title
          </label>
          <input
            className={k.input}
            id="title"
            name="title"
            required
            minLength={3}
            maxLength={120}
            placeholder="Calm settings with grouped toggles"
          />
        </div>
        <div className={s.drop}>
          <label className={k.label} htmlFor="file">
            Screenshot
          </label>
          <input
            className={k.input}
            id="file"
            name="file"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            aria-describedby="file-hint"
          />
          <span id="file-hint" className={k.hint}>
            PNG, JPEG, WebP or GIF up to 8 MB. PNGs give the most accurate palette.
          </span>
        </div>
        <p className={s.or}>or</p>
        <div className={k.field}>
          <label className={k.label} htmlFor="url">
            Link to a public page
          </label>
          <input
            className={k.input}
            id="url"
            name="url"
            type="url"
            inputMode="url"
            placeholder="https://"
            aria-describedby="url-hint"
          />
          <span id="url-hint" className={k.hint}>
            With a screenshot, the link is kept as the source. Without one, the draft waits for a
            capture.
          </span>
        </div>
        <div className={k.row}>
          <button className={k.button} type="submit">
            Create draft
          </button>
        </div>
      </form>
    </div>
  );
}
