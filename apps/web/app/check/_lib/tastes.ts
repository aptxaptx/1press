import { BUILTIN_TASTES } from '@1press/taste/press/tastes';
import type { Taste } from '@1press/taste/press/types';
import type { TasteChoice } from './shape';

/** Plain-text tokens for one taste, the shape prompt.ts expects. */
export function tasteTokensText(t: Taste): string {
  const k = t.tokens;
  const p = k.color[k.scheme];
  const font = (f: string) => f.split(',')[0]?.replace(/["']/g, '').trim() ?? f;
  return [
    `${k.scheme} scheme`,
    `canvas ${p.canvas}, surface ${p.surface}, text ${p.ink}, muted ${p.muted}, border ${p.line}, accent ${p.accent}`,
    `headlines ${font(k.type.head.family)} ${k.type.head.weight}, body ${font(k.type.body.family)} ${k.type.body.weight}`,
    `type sizes ${k.type.scale.join(', ')}px`,
    `${k.space.grid}px spacing grid`,
    `radius ${k.radius.control}px controls, ${k.radius.card}px cards${k.radius.pill ? ', pill primary button' : ''}`,
    t.credit,
  ].join('; ');
}

/** The built-in tastes as picker choices, computed on the server so the client stays light. */
export function tasteChoices(): TasteChoice[] {
  return BUILTIN_TASTES.map((t) => ({ id: t.id, name: t.label, tokens: tasteTokensText(t) }));
}
