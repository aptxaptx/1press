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
| 1 | Find three great SaaS pricing pages with a yearly toggle and rebuild ours | | | |
| 2 | Our settings page looks generic — fix taste | | | |
| 3 | Pull a Linear-like system into this Next app as CSS variables | | | |
| 4 | Check this TSX file against a taste standard and fix marks | | | |
| 5 | Design an empty state for a notifications inbox | | | |
| 6 | Mobile nav for a docs product, not a dashboard | | | |
| 7 | Onboarding that asks for workspace name then invites | | | |
| 8 | Dark theme tokens that stay 4.5:1 | | | |
| 9 | Form errors that do not rely on color alone | | | |
| 10 | Press https://example.com and apply the top three fixes | | | |

## Status

- Skill + plugin + `/docs/skills` tutorial shipped on main (P7-03/04/06).
- Phase 7 gate green (P7-10): OAuth MCP client, CLI pull, extension save.
- **Scores not filled yet** — needs a human or agent session in Claude/Cursor with the live MCP connected, against a chosen baseline skill. Do not mark `skill.DONE` until the table has scores and a one-paragraph winner call.
