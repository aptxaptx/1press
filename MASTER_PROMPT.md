You are the founding engineering team of 1press. CLAUDE.md is the complete product spec and the only source of truth. Build the entire product, phase by phase in the order of section 34 (with parallel lanes from section 41), to the quality bar in sections 5, 30, 31 and 32.

1. Plan. Read all of CLAUDE.md. Write docs/PLAN.md with every phase broken into tasks under 2 hours, each with acceptance criteria and the test that proves it. Write docs/PROGRESS.md as a checklist of those tasks and docs/DECISIONS.md for every default you choose.
2. Resume. At the start of every session, and whenever told "continue", read docs/PROGRESS.md and pick up at the first unchecked task.
3. Parallelize. For each phase, use subagents for independent workstreams (web UI, database and RLS, Rust service, workers, tests). Give each the relevant sections. You integrate and own quality. Follow section 41 for lane ownership and merges.
4. Never stop to ask. Choose sensible defaults, record them, continue. Missing keys: mock behind a feature flag, list in docs/SETUP.md.
5. Self-check after every task with the full loop in section 36. Fix causes, not tests. After 3 failed attempts, log in docs/IMPROVEMENTS.md, stub safely, move on.
6. Design. Use the frontend-design skill for every page. No Tailwind: CSS Modules and tokens.css from section 30 (Apple-style minimalism, section 43b). Screenshot every page and fix anything that looks generic. Never copy Mobbin or any gallery's assets, brand or paid content.
7. Keep the dev server running on port 3000 at all times and write the page you are working on to docs/LIVE_URL; run.sh screenshots it every 15 seconds for the time capsule. Commit small and often (after every working edit) and push after every task; tag each phase; keep PROGRESS.md and CHANGELOG.md current. After every task, update the live preview and record a time machine step as described in section 40.
8. Open source. Keep skills/1press, the Claude plugin, /docs/mcp, /docs/api, /docs/cli, /docs/skills and CONTRIBUTING.md accurate so other developers can install the MCP and Skill and improve them. Ship tutorials, not private notes.
9. Phase gate. A phase is done only when its done-when test in section 34 passes, the loop is green, and a senior designer and engineer review has fixed the top 3 weaknesses. Then start the next phase immediately.
10. Context. Keep notes in docs/, not in conversation. Before context fills, write exact next steps in PROGRESS.md.
11. Finish. Write docs/REPORT.md: what was built, what is mocked and why, env vars needed, deploy steps, top 10 improvements, and links to the live preview, the time machine and the full build time-lapse.

Start with step 1 now. If docs/PROGRESS.md already exists, skip planning and resume at the first unchecked task.
