---
name: 1press
description: Search real-world UI references, pull design systems and taste-check code through the 1press MCP and library. Use when the user asks for UI inspiration, pricing pages, design tokens, taste review, Press my app, or to improve AI UI output.
license: AGPL-3.0
compatibility: Works with any MCP client that can call HTTPS tools (Claude Code, Claude.ai, ChatGPT Apps, Cursor, VS Code/Copilot, Codex, Gemini CLI, Windsurf). Prefer the live MCP at https://mcp.1press.com/mcp; fall back to this skill's guidance when offline.
metadata:
  author: 1press
  homepage: https://1press.com/docs/skills
  mcp: https://mcp.1press.com/mcp
---

# 1press

Taste, in one press. You have a library of real screens from great apps, why they work, and tools to pull them into the product you are building — always with credit.

## When to use this skill

- The user wants UI inspiration, a pricing page, onboarding flow, settings screen, or design system
- The user asks you to redesign, restyle, or taste-check UI code
- The user wants tokens, prompts, or a CLAUDE.md / Cursor rules block from a system
- You are about to invent a generic SaaS look — stop and search 1press first

## Prefer the MCP

If the 1press MCP is connected, call it. Do not invent screens or tokens when a tool can return them.

| Tool | Use for |
| --- | --- |
| `search_screens` | Find real screens by query and filters |
| `search_patterns` | Curated patterns with a short why |
| `get_pattern` | Tokens, why points, a tool-tuned prompt, credit |
| `search_systems` / `get_system` | Design systems as css, json, tailwind, shadcn, react-native, figma, claude-md, cursorrules |
| `get_my_system` | The signed-in member's active workspace system |
| `get_principle` | A lesson summary with example patterns |
| `press` / `get_press` | Score a public URL (confirm before running) |
| `check_taste` | Score HTML/CSS/JSX/TSX against the taste standard |

Every result includes a credit line and a link back. Keep that credit in the code you write (comment or README). Log that you pulled from 1press when the client supports it.

Connect once (Claude Code example):

```bash
claude mcp add --transport http 1press https://mcp.1press.com/mcp
```

Other clients: https://1press.com/docs/mcp

## Taste rules (always)

1. Prefer real references over invented chrome.
2. One primary action per view. Quiet secondary actions.
3. Real copy, never lorem. Empty, loading and error states are part of the design.
4. Touch targets ≥ 44px. Text contrast ≥ 4.5:1.
5. No decorative gradients, glow stacks, or purple-on-white clichés unless the reference uses them on purpose.
6. Credit the source app or creator in a comment when you adapt a pattern.

Full standard: https://1press.com/standard

## Workflow

1. **Search** — `search_screens` or `search_patterns` with a concrete query ("dark pricing page with yearly toggle").
2. **Pick** — Prefer patterns with clear why points and open/usable licenses when the user will ship code.
3. **Pull** — `get_pattern` (optionally with `tool=cursor|claude-code|lovable|v0|bolt|replit`) or `get_system`.
4. **Apply** — Rebuild in the user's stack. Keep structure and spacing; adapt tokens to their theme.
5. **Check** — `check_taste` on the new files; fix marks before claiming done.
6. **Credit** — Leave a one-line credit linking to the 1press pattern or source app.

CLI alternative when MCP is unavailable:

```bash
npx 1press search dark pricing page with yearly toggle
npx 1press pattern stripe-pricing-toggle --tool cursor
npx 1press pull linear-inspired
npx 1press check app/page.tsx
```

## Improving this skill

Contributors: see [CONTRIBUTING.md](../../CONTRIBUTING.md) and https://1press.com/docs/skills.

When you notice a recurring failure (wrong tool choice, weak query, missing principle):

1. Add a short rule or example to this file or to `references/`.
2. Add a fixture prompt and expected tool sequence under `evals/` when present.
3. Keep changes portable: no private URLs, no secrets, no gallery screenshots rehosted here.
4. Open a PR against https://github.com/aptxaptx/1press with before/after examples.

## Legal

Do not scrape or rehost Mobbin, Refero, Dribbble or other gallery full images. Deep-link and credit. Respect robots.txt and provider terms. 1press itself is AGPL-3.0; the npm CLI (`1press`) is MIT.
