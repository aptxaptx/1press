'use client';

import { useState } from 'react';
import { useToast } from '@1press/ui';
import type { PromptTool } from '@1press/taste';
import { track } from '@/lib/community/analytics';
import s from './CopyPrompt.module.css';

// Local copy of PROMPT_TOOL_LABELS: importing the prompt module would ship the builders to the client.
const LABELS: Record<PromptTool, string> = {
  'claude-code': 'Claude Code',
  cursor: 'Cursor',
  lovable: 'Lovable',
  v0: 'v0',
  bolt: 'Bolt',
  replit: 'Replit',
};

async function writeClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

/**
 * The pattern's one primary action: pick your AI tool, copy its prompt. Each copy logs one
 * pull; the count updates at once and settles to the server's number.
 */
export function CopyPrompt({
  itemId,
  itemType = 'pattern',
  variants,
  initialPulls,
}: {
  itemId: string;
  itemType?: 'pattern' | 'screen';
  variants: Record<PromptTool, string>;
  initialPulls: number;
}) {
  const tools = Object.keys(variants) as PromptTool[];
  const [tool, setTool] = useState<PromptTool>(tools[0] ?? 'claude-code');
  const [pulls, setPulls] = useState(initialPulls);
  const [open, setOpen] = useState(false);
  const toast = useToast();

  async function copy() {
    await writeClipboard(variants[tool]);
    setPulls((n) => n + 1);
    track('pull', { item_type: itemType, item_id: itemId, source: 'copy' });
    toast({
      title: 'Prompt copied',
      description: `Paste it into ${LABELS[tool]}.`,
      tone: 'success',
    });
    try {
      const res = await fetch('/api/pulls', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ itemType, itemId, source: 'copy', client: tool }),
        keepalive: true,
      });
      if (res.ok) {
        const body = (await res.json()) as { pulls: number };
        setPulls(body.pulls);
      }
    } catch {
      /* the copy itself worked; the count catches up next visit */
    }
  }

  return (
    <div className={s.box}>
      <fieldset className={s.tools}>
        <legend className={s.legend}>Copy the prompt for</legend>
        <div className={s.options}>
          {tools.map((t) => (
            <label key={t} className={s.option}>
              <input
                type="radio"
                name={`tool-${itemId}`}
                value={t}
                checked={tool === t}
                onChange={() => setTool(t)}
              />
              <span>{LABELS[t]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <button type="button" className={s.copy} onClick={copy}>
        Copy prompt for {LABELS[tool]}
      </button>
      <p className={s.meta}>
        <span data-testid="pull-count">
          {pulls.toLocaleString('en-US')} {pulls === 1 ? 'pull' : 'pulls'}
        </span>
        <button
          type="button"
          className={s.preview}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? 'Hide prompt' : 'Read the prompt'}
        </button>
      </p>
      {open && <pre className={s.text}>{variants[tool]}</pre>}
    </div>
  );
}
