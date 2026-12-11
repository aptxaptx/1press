/**
 * Gold set accuracy (P4-11, section 19): how well tags match human labels. Screen type is
 * scored as accuracy; UI elements as micro-averaged precision, recall and F1 over all labels.
 */

export interface Labeled {
  screenType: string;
  uiElements: string[];
}

export interface Accuracy {
  labels: number;
  screenTypeAccuracy: number;
  elementsPrecision: number;
  elementsRecall: number;
  elementsF1: number;
  /** Most frequent wrong screen types, as gold -> predicted with counts. */
  confusions: { gold: string; predicted: string; count: number }[];
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;

export function accuracy(pairs: { gold: Labeled; predicted: Labeled }[]): Accuracy {
  let typeHits = 0;
  let tp = 0;
  let fp = 0;
  let fn = 0;
  const conf = new Map<string, number>();
  for (const { gold, predicted } of pairs) {
    if (gold.screenType === predicted.screenType) typeHits++;
    else {
      const k = `${gold.screenType}\u0000${predicted.screenType}`;
      conf.set(k, (conf.get(k) ?? 0) + 1);
    }
    const g = new Set(gold.uiElements);
    const p = new Set(predicted.uiElements);
    for (const e of p) {
      if (g.has(e)) tp++;
      else fp++;
    }
    for (const e of g) if (!p.has(e)) fn++;
  }
  const precision = tp + fp ? tp / (tp + fp) : 1;
  const recall = tp + fn ? tp / (tp + fn) : 1;
  return {
    labels: pairs.length,
    screenTypeAccuracy: pairs.length ? r3(typeHits / pairs.length) : 0,
    elementsPrecision: r3(precision),
    elementsRecall: r3(recall),
    elementsF1: r3(precision + recall ? (2 * precision * recall) / (precision + recall) : 0),
    confusions: [...conf]
      .map(([k, count]) => {
        const [gold, predicted] = k.split('\u0000') as [string, string];
        return { gold, predicted, count };
      })
      .sort((a, b) => b.count - a.count || a.gold.localeCompare(b.gold))
      .slice(0, 10),
  };
}

/** Fails a check run when the new eval is worse than the previous one by more than `tolerance`. */
export function regression(prev: Accuracy | null, next: Accuracy, tolerance = 0.02): string[] {
  if (!prev) return [];
  const out: string[] = [];
  if (next.screenTypeAccuracy < prev.screenTypeAccuracy - tolerance)
    out.push(
      `screen type accuracy fell from ${prev.screenTypeAccuracy} to ${next.screenTypeAccuracy}`,
    );
  if (next.elementsF1 < prev.elementsF1 - tolerance)
    out.push(`UI element F1 fell from ${prev.elementsF1} to ${next.elementsF1}`);
  return out;
}

/** Pick screens to label: spread across screen types and apps, desktop light renders first. */
export function sampleForLabeling<
  T extends { id: string; screenType: string | null; appId: string },
>(rows: T[], limit: number): T[] {
  const byType = new Map<string, T[]>();
  for (const r of rows) {
    const k = r.screenType ?? 'other';
    if (!byType.has(k)) byType.set(k, []);
    byType.get(k)!.push(r);
  }
  const queues = [...byType.values()].map((list) => {
    // Round-robin apps inside each type so one app does not dominate.
    const byApp = new Map<string, T[]>();
    for (const r of list) {
      if (!byApp.has(r.appId)) byApp.set(r.appId, []);
      byApp.get(r.appId)!.push(r);
    }
    const out: T[] = [];
    const lanes = [...byApp.values()];
    for (let i = 0; out.length < list.length; i++) for (const l of lanes) if (l[i]) out.push(l[i]!);
    return out;
  });
  const picked: T[] = [];
  for (let i = 0; picked.length < limit; i++) {
    let any = false;
    for (const q of queues)
      if (q[i] && picked.length < limit) {
        picked.push(q[i]!);
        any = true;
      }
    if (!any) break;
  }
  return picked;
}
