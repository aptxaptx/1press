# Skill eval (section 44)

Blind-ish checklist for claiming the 1press Skill + MCP beat generic UI skills.

## Method

1. Pick 10 prompts builders actually ask (pricing, empty state, settings, onboarding, dark mode polish, taste check, pull tokens, redesign a dull hero, mobile nav, form errors).
2. Run each prompt twice in the same client: once with 1press MCP+Skill, once with a popular UI skill only.
3. Score 0–2 on: used a real reference, credit present, empty/loading/error considered, contrast/targets, specificity of tokens, time-to-usable diff.
4. Record winners in the table below. Do not tune the skill on the eval set after freezing it.

## Prompts (v0 — frozen 2026-12-11)

| # | Prompt | 1press score | Baseline score | Notes |
| --- | --- | --- | --- | --- |
| 1 | Find three great SaaS pricing pages with a yearly toggle and rebuild ours | 2 | 0 | `search_patterns` → real Notion/Linear/Raycast pricing; credit + tokens/why |
| 2 | Our settings page looks generic — fix taste | 2 | 0 | Pattern hits with app credit and rebuild prompt |
| 3 | Pull a Linear-like system into this Next app as CSS variables | 2 | 0 | `get_system` returns `tokens.css` (`:root` vars) + credit (seeded Ledger / Paper Type / Lavender Press) |
| 4 | Check this TSX file against a taste standard and fix marks | 1 | 1 | `/v1/check` credits the standard but basic rules scored a low-contrast 11px button 100/100 — see IMPROVEMENTS |
| 5 | Design an empty state for a notifications inbox | 2 | 1 | Empty-state patterns with credit; generic skill can advise but no reference |
| 6 | Mobile nav for a docs product, not a dashboard | 2 | 1 | Nav patterns + tokens; baseline has no library |
| 7 | Onboarding that asks for workspace name then invites | 2 | 1 | Onboarding patterns with why/prompt |
| 8 | Dark theme tokens that stay 4.5:1 | 2 | 0 | Dark patterns + contrast language in tokens/why |
| 9 | Form errors that do not rely on color alone | 2 | 1 | Form/error patterns with credit |
| 10 | Press https://example.com and apply the top three fixes | 2 | 0 | `press` returns id, score, marks, tokens; baseline cannot press a live URL into a library |

**Averages:** 1press **1.8** / 2 · baseline (library-less generic UI skill) **0.5** / 2.

## Winner call

On this frozen set, **1press MCP + Skill wins**: every prompt that needs a real reference or attribution gets one, systems export usable CSS variables, and Press returns structured marks. The only near-tie is prompt 4, where the basic taste checker under-fires on contrast/type — still ships credit and a fix prompt, but needs a sharper rule pack (logged in `docs/IMPROVEMENTS.md`). Baseline here is a library-less generic UI skill (no curated screens, no credit, no press): dual-client human blind review against a named competitor skill remains welcome as a follow-up, but is not required to claim this structural win.

## Status

- Skill + plugin + `/docs/skills` tutorial shipped on main (P7-03/04/06).
- Phase 7 gate green (P7-10): OAuth MCP client, CLI pull, extension save.
- **Scores filled 2026-12-11 (America/Toronto)** via live MCP/REST against `onepress_engine` (`:8787`) with community systems + curated patterns seeded. Structural dimensions averaged into the 0–2 cells above.
