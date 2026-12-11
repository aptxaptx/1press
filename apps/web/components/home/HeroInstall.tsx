'use client';

import { useState } from 'react';
import s from './HeroInstall.module.css';

const MCP_URL = 'https://mcp.1press.com/mcp';

const SKILL_ZIP = 'https://1press.com/skills/1press.zip';
const skillCli = (agent: string) => `npx skills add 1press/1press --agent ${agent}`;

/** Every client gets both: the MCP (live library) and the Skill (portable SKILL.md know-how). */
const TABS = [
  {
    id: 'claude-code',
    label: 'Claude Code',
    mcp: `claude mcp add --transport http 1press ${MCP_URL}`,
    skill: '/plugin marketplace add 1press/1press && /plugin install 1press@1press',
  },
  {
    id: 'claude',
    label: 'Claude',
    mcp: `Settings → Connectors → Add custom connector → ${MCP_URL}`,
    skill: `Settings → Capabilities → Skills → Upload ${SKILL_ZIP}`,
  },
  {
    id: 'chatgpt',
    label: 'ChatGPT',
    mcp: `Settings → Apps → Developer mode → Create app → ${MCP_URL}`,
    skill: `Settings → Skills → Upload ${SKILL_ZIP}`,
  },
  {
    id: 'cursor',
    label: 'Cursor',
    mcp: `{ "mcpServers": { "1press": { "url": "${MCP_URL}" } } }`,
    skill: skillCli('cursor'),
  },
  {
    id: 'vscode',
    label: 'VS Code',
    mcp: `code --add-mcp '{"name":"1press","type":"http","url":"${MCP_URL}"}'`,
    skill: skillCli('github-copilot'),
  },
  {
    id: 'codex',
    label: 'Codex',
    mcp: `codex mcp add 1press --url ${MCP_URL}`,
    skill: skillCli('codex'),
  },
  {
    id: 'gemini',
    label: 'Gemini',
    mcp: `gemini mcp add --transport http 1press ${MCP_URL}`,
    skill: skillCli('gemini-cli'),
  },
  {
    id: 'windsurf',
    label: 'Windsurf',
    mcp: `{ "mcpServers": { "1press": { "serverUrl": "${MCP_URL}" } } }`,
    skill: skillCli('windsurf'),
  },
  {
    id: 'any',
    label: 'Any MCP',
    mcp: MCP_URL,
    skill: 'npx skills add 1press/1press',
  },
] as const;

const PROMPT = [
  { k: 'you', t: 'Use 1press to find three great pricing pages,' },
  { k: 'you', t: 'pick the best pattern and rebuild ours with it.' },
  { k: 'blank', t: '' },
  { k: 'tool', t: '1press.search  "pricing page, yearly toggle"' },
  { k: 'tool', t: '1press.pattern "linear-pricing"  · why it works, tokens' },
  { k: 'ok', t: '✓ Rebuilt app/pricing/page.tsx with credit to Linear' },
];

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={s.copy}
      aria-label={done ? 'Copied' : label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        } catch {
          /* clipboard blocked: the text stays selectable */
        }
      }}
    >
      {done ? (
        <svg
          viewBox="0 0 20 20"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 20 20"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <rect x="7" y="7" width="10" height="10" rx="2" />
          <path d="M13 4.5V4a1 1 0 00-1-1H4a1 1 0 00-1 1v8a1 1 0 001 1h.5" strokeLinecap="round" />
        </svg>
      )}
    </button>
  );
}

/** Daytona-style install panel: pick your AI, copy one line, then the prompt to try. */
export function HeroInstall() {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('claude-code');
  const [kind, setKind] = useState<'mcp' | 'skill'>('mcp');
  const current = TABS.find((t) => t.id === tab)!;
  const install = current[kind];
  const promptText = PROMPT.filter((l) => l.k === 'you')
    .map((l) => l.t)
    .join(' ');
  return (
    <div className={s.panel}>
      <div className={s.box}>
        <div className={s.head}>
          <div className={s.kinds} role="radiogroup" aria-label="What to install">
            {(['mcp', 'skill'] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                className={s.kind}
                onClick={() => setKind(k)}
              >
                {k === 'mcp' ? 'MCP' : 'Skill'}
              </button>
            ))}
          </div>
          <span className={s.hint}>
            {kind === 'mcp' ? 'Live library inside your AI' : 'Taste rules your AI follows offline'}
          </span>
        </div>
        <div className={s.tabs} role="tablist" aria-label="Install 1press in">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === tab}
              className={s.tab}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className={s.line} role="tabpanel">
          <code className={s.cmd}>{install}</code>
          <CopyButton text={install} label={`Copy the ${current.label} ${kind} install`} />
        </div>
      </div>
      <div className={`${s.box} ${s.prompt}`}>
        <CopyButton text={promptText} label="Copy the example prompt" />
        <pre className={s.pre}>
          {PROMPT.map((l, i) => (
            <span key={i} className={s[l.k]}>
              {l.k === 'you' && <span className={s.caret}>› </span>}
              {l.t}
              {'\n'}
            </span>
          ))}
        </pre>
      </div>
    </div>
  );
}
