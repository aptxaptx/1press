/** View model for a press result: taste, titles and media paths. */
import type { Taste, TasteTokens } from '@1press/taste/press/index';
import { mediaUrlToRelative, thumbOf } from './storage';
import type { PressRow } from './store';
import { resolveTaste } from './tastes';

export interface ResultView {
  taste: Taste | null;
  tasteLabel: string;
  inspiredBy: string | null;
  subject: string;
  title: string;
  tokens: TasteTokens | null;
  beforeThumb: string | null;
  afterThumb: string | null;
}

export function hostOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return null;
  }
}

function hasTokens(t: PressRow['tokens']): t is TasteTokens {
  return !!t && typeof t === 'object' && 'color' in t && 'type' in t;
}

export async function resultView(row: PressRow): Promise<ResultView> {
  const taste = await resolveTaste(row.taste_id);
  const tasteLabel = taste?.label ?? 'a custom taste';
  const subject = hostOf(row.input_url) ?? 'Your screenshot';
  return {
    taste,
    tasteLabel,
    inspiredBy: taste?.inspiredBy.name ?? null,
    subject,
    title: `${subject} in a ${tasteLabel} taste`,
    tokens: hasTokens(row.tokens) ? row.tokens : (taste?.tokens ?? null),
    beforeThumb: thumbOf(mediaUrlToRelative(row.before_url)),
    afterThumb: thumbOf(mediaUrlToRelative(row.after_url)),
  };
}
