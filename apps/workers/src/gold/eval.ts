import type { Sql } from '@1press/db';
import type { PageSample } from '@1press/taste';
import { tagScreen, type TagScreenOptions } from '../analyze/tag';
import { config, isLive } from '../config';
import { keyForUrl } from '../recrawl/recrawl';
import type { Storage } from '../storage';
import type { OutlineNode } from '../types';
import { accuracy, regression, type Accuracy } from './metrics';

/**
 * Tagging eval (P4-11): re-tag every gold-labeled screen with the current tagger and compare.
 * Inputs come from the page sample saved at capture (sample.json beside the images) or, for
 * older captures, a text-only sample from the stored OCR text.
 */

export interface EvalResult extends Accuracy {
  tagger: string;
  model: string | null;
  costCents: number;
  regressions: string[];
  id: string | null;
}

/** Key of the page sample saved next to a screen's full image. */
export const sampleKey = (imageKey: string) => imageKey.replace(/\/[^/]+$/, '/sample.json');

interface GoldRow {
  screen_id: string;
  gold_type: string;
  gold_elements: string[];
  image_url: string;
  ocr_text: string;
  title: string | null;
  page_url: string | null;
  app_name: string;
}

export async function runEval(
  sql: Sql,
  store: Storage,
  opts: TagScreenOptions & { save?: boolean } = {},
): Promise<EvalResult | null> {
  const rows = await sql<GoldRow[]>`
    select g.screen_id, g.screen_type as gold_type, g.ui_elements as gold_elements, s.image_url, s.ocr_text,
      s.title, s.page_url, a.name as app_name
    from public.gold_labels g join public.screens s on s.id = g.screen_id join public.apps a on a.id = s.app_id`;
  if (!rows.length) return null;
  const live = opts.live ?? isLive('anthropic');
  const pairs = [];
  let costCents = 0;
  for (const r of rows) {
    const key = keyForUrl(store, r.image_url);
    const saved = key ? await store.get(sampleKey(key)) : null;
    const parsed = saved
      ? (JSON.parse(saved.toString('utf8')) as { sample: PageSample; outline?: OutlineNode })
      : null;
    const view = key ? await store.get(key.replace(/-full\.webp$/, '-view.webp')) : null;
    const res = await tagScreen(
      {
        url: r.page_url ?? '',
        title: r.title ?? '',
        appName: r.app_name,
        sample: parsed?.sample ?? textSample(r),
        ...(parsed?.outline ? { outline: parsed.outline } : {}),
        ...(view ? { screenshot: view } : {}),
      },
      { ...opts, live },
    );
    costCents += res.usage?.costCents ?? 0;
    pairs.push({
      gold: { screenType: r.gold_type, uiElements: r.gold_elements },
      predicted: { screenType: res.tags.screenType, uiElements: res.tags.uiElements },
    });
  }
  const acc = accuracy(pairs);
  const tagger = live ? 'claude' : 'heuristic';
  const model = live ? config.models.tag : null;
  const [prev] = await sql<Accuracy[]>`
    select labels, screen_type_accuracy as "screenTypeAccuracy", elements_precision as "elementsPrecision",
      elements_recall as "elementsRecall", elements_f1 as "elementsF1", confusions
    from public.tagging_evals where tagger = ${tagger} order by created_at desc limit 1`;
  const regressions = regression(prev ?? null, acc);
  let id: string | null = null;
  if (opts.save !== false) {
    const [row] = await sql<{ id: string }[]>`
      insert into public.tagging_evals ${sql({
        tagger,
        model,
        labels: acc.labels,
        screen_type_accuracy: acc.screenTypeAccuracy,
        elements_precision: acc.elementsPrecision,
        elements_recall: acc.elementsRecall,
        elements_f1: acc.elementsF1,
        confusions: sql.json(acc.confusions as never),
        cost_cents: costCents,
      })} returning id`;
    id = row!.id;
  }
  return { ...acc, tagger, model, costCents, regressions, id };
}

function textSample(r: GoldRow): PageSample {
  return {
    url: r.page_url ?? '',
    title: r.title ?? '',
    viewport: { width: 1440, height: 900 },
    theme: 'light',
    elements: [],
    headings: [],
    text: r.ocr_text,
    focusVisible: null,
    rootVars: {},
  } as PageSample;
}
