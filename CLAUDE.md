# 1press product spec

1press is the infrastructure for taste: a free library of great real-world UI that anyone building with AI can search, learn from and pull into their product in one press, through the website, the MCP or any AI app. This file is the single source of truth.

Contents: Part A Strategy (1 to 7) · Part B Product (8 to 20) · Part C Engine (21 to 23) · Part D Growth (24 to 27) · Part E Engineering (28 to 33) · Part F Execution (34 to 40).

# Part A. Strategy

## 1. Summary

- Goal: make great design usable by anyone building with AI.
- Vision: YouTube for taste. Creators publish taste as patterns and design systems; builders pull them into whatever their AI builds; every use is a view credited to the creator.
- Wedge: a Mobbin-quality library of real apps, captured by our own Explorer, with instant search and an MCP that puts it inside Claude, ChatGPT and Cursor.
- Signature moment: Press my app. Paste your app's link, press once, watch it reprint in great taste.
- Model: free while the community grows; pricing decided later from usage.

## 2. Goal and metrics

| Metric | Definition | Why |
| --- | --- | --- |
| Weekly pulls (north star) | Prompt copies + MCP and API calls + exports per week | Taste actually used in products |
| Activation | Share of new visitors who pull within their first session | Value in under 60 seconds |
| Aha rate | Share of users whose pull lands in their own project (MCP call or copy plus return visit) | Proof it works |
| Week-4 retention | Share of activated users still pulling in week 4 | Habit |
| Creator pulls | Pulls per creator per week | The creator side of YouTube for taste |
| Benchmark lift | Blind-vote win rate of AI output with 1press vs without | Proof of taste |

## 3. Users and jobs

| User | Job to be done | What 1press gives them |
| --- | --- | --- |
| Builders shipping with AI (indie hackers, founders, PMs, engineers) | "My app works but looks generic; make it look great without a designer" | Press my app, Copy prompt, MCP inside their AI tool |
| Startups without a designer | "Set up a real design system fast" | Design systems to pull or fork, brand builder later |
| Designers and creators | "Get reach and credit for my taste" | Profile, publishing, pull counts, featured placement |
| Learners | "Understand why good design works" | Why points on every pattern, knowledge library, taste drills |
| AI tools and agents | "Find a good pattern for this screen" | MCP and API with credited, structured results |

## 4. Brand

- Name: 1press (one press). One press from taste to product; echoes the printing press, which put craft in everyone's hands.
- Promise: taste, in one press.
- Mission: keep human taste at the center of software as AI builds everything.
- Personality: quiet, exact, generous with credit. A curator, not a hype machine.
- Voice: plain words, short sentences, no hype words, no emoji. Roast mode is honest and funny about designs, never people.
- Visual identity: inspired by Fly.io's design system, made our own. A soft near-white lavender canvas, a warm humanist serif for headlines, a friendly grotesque for body text, a violet accent for primary actions, and hand-drawn illustrations with character. Calm and generous, so the screens in the library stay the star. Full system in section 30.
- Signature motif: a hand-drawn printing press and its roller, our mascot illustration, used in the Press my app animation, empty states and loading states. Commission original illustrations; never reuse Fly.io's artwork or exact palette.

## 5. Taste standard

The written test for what 1press features. Published at /standard.

Baseline rules (automated in the taste checker):

- One primary action per screen; clear hierarchy through size and contrast.
- Restraint: about 4 type sizes, 2 weights, 1 accent, a 4px spacing grid.
- Real content: no hype copy, decorative gradients or emoji icons.
- Accessible: 4.5:1 text contrast, 44px targets, visible focus.

Curator rubric (human, 1 to 5 each): hierarchy, composition, typography, color, copy, craft, originality. Featured items average 4 or more and show 3 annotated callouts explaining why they work.

## 6. Positioning and moat

- Mobbin shows you good design. 1press lets your AI use it, explains why it works, and credits who made it.
- The moat is data and relationships: the largest credited, tagged, scored and versioned dataset of real UI, the benchmark that proves it improves AI output, and the creators who publish there first.
- Features can be copied; the dataset, the taste standard and creator trust cannot be copied quickly.

## 7. Business model

Everything is free while the community grows. Pricing is decided from usage data. Likely paths: the brand builder (affordable designer), private team design systems, higher MCP limits for teams, and a creator revenue share on pulls.

# Part B. Product

## 8. Roles and permissions

| Role | Can do |
| --- | --- |
| Visitor | Browse everything, search, use free tools, Press my app (daily limit), copy prompts (pulls logged anonymously) |
| Member | All of the above plus save, collections, follow, vote, comment, submit, API key, MCP above the free limit, workspace |
| Creator | All member rights plus public profile, publish patterns and systems, pull analytics |
| Curator | Approve, reject or request changes; feature; edit tags; moderate comments |
| Admin | Users and roles, Explorer, budgets, takedowns, settings |

## 9. Sitemap and navigation

Primary navigation is a simple top bar: Library, Press, Systems, Learn, Tools, with a violet Press my app button on the right. Cmd+K search is on every page.

| Area | Routes |
| --- | --- |
| Home | / (Press my app field, trending, featured weekly, featured creators) |
| Library | /library, /screens/\[id\], /flows/\[slug\], /p/\[slug\] (pattern), /a/\[slug\] (app), /a/\[slug\]/history |
| Press | /press, /r/\[id\] (shared result), /dna/\[domain\] (Taste DNA card) |
| Systems | /systems, /s/\[slug\], /s/\[slug\]/export |
| Creators | /creators, /@\[handle\], /studio |
| Learn | /learn, /learn/\[track\]/\[slug\], /glossary/\[term\], /standard |
| Tools | /tools, /tools/\[tool\], /check |
| Community | /weekly, /weekly/\[issue\], /benchmark, /collections/\[id\], /submit |
| Account | /signin, /me, /me/saved, /me/workspace, /me/keys, /me/settings |
| Staff | /curate, /admin |
| Developers | /docs/mcp, /docs/api, /docs/cli |
| SEO hubs | /examples/\[screen-type\], /examples/\[screen-type\]/\[category\], /ui-elements/\[element\], /flows/type/\[flow-type\], /compare/\[app\]-vs-\[app\] |
| Legal and info | /about, /guidelines, /terms, /privacy, /takedown, /status |

## 10. Library: screens, flows, patterns and apps

- Screen: one captured image with platform, screen type, UI elements, colors, OCR text and taste score.
- Flow: an ordered strip of screens (sign up, onboarding, checkout, cancel) with a note on each step's purpose.
- Pattern: a curated screen with why points, tokens, prompt and rubric score. Every pattern is a screen; not every screen is a pattern yet.
- Element crop: a single component cut from a screen (date picker, toast, paywall card), searchable on its own.
- App page: all screens, flows and patterns of one product, its design system summary, Taste DNA, and capture history showing redesigns over time.
- Pattern page: large screenshot or video; why it works (3 to 5 points linked to /learn); tokens as swatches and JSON; Copy prompt with variants for Claude Code, Cursor, Lovable, v0 and Bolt; MCP snippet; credit; related items; save, collect, vote, share, report; pull count; comments.
- Compare: the same flow from two apps side by side.
- Taxonomy: 60+ screen types, 100+ UI elements, 30+ flow types, styles and categories, kept in one taxonomy table.

## 11. Search

Search is the core of the product; it must be instant and understand design language.

- One box with Cmd+K; results as you type in under 100 ms.
- Plain language: "dark pricing page with yearly toggle", "onboarding with progress bar", "fintech dashboard like Mercury".
- Filters: platform, screen type, UI element, flow type, category, style, color, app, creator, date captured.
- Visual search: drop a screenshot, find similar screens. Color search: pick a color. Text search: any words that appear on a screen (OCR).
- Results: grid with hover preview; group by app or flow; sort by relevance, trending, new, most pulled.
- Tech: hybrid ranking of Postgres full-text, text embeddings and image embeddings in pgvector, served by the Rust service with caching.
- Quality: a golden set of 200 real queries measured on every change (precision at 10, zero-result rate); zero-result queries feed the Explorer backlog.
- Available through the MCP and API, so AI tools search 1press directly.

## 12. Press my app (signature experience)

1. Input: paste a URL, or drop a screenshot. No sign-up for the first 3 presses a day.
2. Choose a taste: Linear, Stripe, Things, Arc, any public design system, or "surprise me" from the best match.
3. Press: a printing-press roller sweeps across the page while 1press captures the page, scores it and generates the reprint.
4. Result at /r/\[id\]: before and after slider, taste score, top 5 marks with fixes, the tokens of the chosen taste, and one Copy prompt that makes the real app match.
5. Share: a card sized for X, LinkedIn and Instagram with "pressed on 1press.com".
6. After a successful press: offer sign-up to save it, and the MCP install to keep the taste in every future screen.

Rules: cached by URL and taste; public sites only; logos never reproduced in reprints; reprints labeled "inspired by", not affiliated; daily AI budget with graceful fallback.

## 13. Taste checker

- Input: pasted code, uploaded file, or URL.
- Rule checks from the taste standard: type scale, typefaces, weights, color count and hues, AI-default look, emoji icons, radius, shadows, spacing grid, alignment, eyebrow labels, hype copy, effects, contrast, touch targets, missing states.
- AI review of a rendered screenshot for hierarchy and composition, scored with the curator rubric.
- Output: score, marks by severity linked to /learn, and a fix prompt using a chosen taste or the member's own system.
- Roast mode: the same findings written as an honest, funny roast with the fixes underneath.
- Pasted code is not stored unless the user shares the result.

## 14. Design systems

- A design system = tokens (color ramps for light and dark, type scale, spacing, radius, shadow, motion) + components (button, input, card, nav, modal, table, toast, tabs) + example screens + usage rules + one master prompt.
- Page /s/\[slug\]: live preview of components with the tokens, light and dark toggle, token tables, rules, credit, pull button, MCP id.
- Sources: extracted by the Explorer from real apps (as "in the spirit of" systems, credited), published by creators, or made with the brand builder.
- Fork and remix: any member forks a public system into their workspace; forks credit and link to the original.
- Versions: every publish is a version; pulls record which version.
- Export: CSS variables, W3C design tokens JSON, Tailwind config, shadcn theme, React Native theme, Figma tokens, CLAUDE.md and .cursorrules. Every export carries a credit line linking back to 1press.

## 15. Creators

- Profile /@handle: avatar, bio, links, specialties, followers, total pulls, published work, badges.
- Joining: apply with a portfolio; curators approve. Invited creators skip review. The first 100 get a founding badge and featured placement.
- Studio /studio: upload screenshots or a URL, auto-extracted tokens and tags (editable), why points, prompt; save draft or submit for review; publish design systems.
- Analytics: pulls over time by source (copy, MCP, API, export, AI app), saves, followers, top items, where their taste is used.
- Notifications: approved, featured, milestones (100 and 1,000 pulls), new followers, comments.
- Claiming: a designer or company can claim an Explorer-captured app or pattern they made; pulls then credit them.
- Future: revenue share on pulls once pricing exists.

## 16. Free tools

Each tool saves to the workspace when signed in and exports tokens plus a prompt.

| Tool | What it does | Runs |
| --- | --- | --- |
| Color palette | One brand color to full light and dark ramps, neutrals, semantic colors, contrast grid | Browser |
| Contrast checker | WCAG AA and AAA for any pair, nearest passing color | Browser |
| Type scale | Font pairing, modular scale, line heights, preview on real UI | Browser |
| Spacing and radius | 4 or 8px grid, radius, shadow and motion tokens | Browser |
| Icon picker | Lucide, Phosphor, Heroicons at one size and stroke | Browser |
| Logo starter | Wordmarks and simple marks from a name, monochrome first | Browser + AI |
| Screenshot to tokens | Palette, type and spacing guessed from an image | Server (AI) |
| Taste DNA | Any website's palette, type, rhythm and one-line taste summary as a card | Server |
| Taste checker | Score code or a URL, roast mode, fix prompt | Browser + server |
| System exporter | Combine tool outputs into one design system in every export format | Browser |

## 17. Learn

- Lessons of 3 to 5 minutes: one principle, illustrated with real library screens, a do and don't pair, and a quiz.
- Tracks: Foundations (hierarchy, grids, typography, color, spacing), Principles (Gestalt, Laws of UX, Nielsen's heuristics), Interaction (states, feedback, motion, forms, navigation), Platforms (Apple HIG, Material, web), History (Bauhaus, Swiss style, Dieter Rams, skeuomorphism to flat, the modern SaaS look), AI-era design (chat UI, agents, generative interfaces).
- Taste drills: two versions of a screen, pick the better one, see why. A one-minute daily drill with a streak.
- Glossary linked inline across the site; progress and badges for members.

## 18. Community

- Submit any app or screen with a note; it enters the curator queue.
- Votes rank items inside the approved library; trending blends pulls, votes and saves with a 7-day decay.
- Threaded comments with moderation; follows and a feed of followed creators; public or private collections.
- Weekly breakdown of one standout app by a curator or creator, emailed and archived.
- Monthly challenge (later): a redesign brief, community votes, winners featured.
- Code of conduct, credit dispute process, and a public log of featuring decisions.

## 19. Curation and quality

- The taste standard and curator rubric (section 5) are the only approval test.
- Queue /curate holds submissions, Explorer drafts and creator drafts; actions are approve, reject with reason, request changes, feature.
- Explorer screens publish automatically with an "auto-captured" label; design systems and featured patterns always need a curator.
- Daily spot checks of auto-captured items; low-confidence tags routed to curators; a human-labeled gold set of 1,000 screens measures tagging accuracy for every model change.
- Takedowns through /takedown handled within 48 hours; a registered DMCA agent.

## 20. Brand builder (later product)

The affordable designer for individuals and startups, free in beta.

1. Brief: product name, what it does, audience, three words for the feel, competitors to avoid looking like.
2. Taste picks: choose 5 to 10 patterns or systems you love.
3. Generate: palette, type pairing, logo and wordmark concepts (SVG, monochrome first), voice guidelines and a full design system.
4. Refine with sliders (warm to cool, dense to airy, sharp to round) and regenerate parts.
5. Ship: exports, a brand sheet, logo files, and an MCP connection so every new screen follows the brand.

# Part C. Engine

## 21. Explorer (always-on crawler)

The Explorer finds great apps, captures them, extracts their design systems and publishes them around the clock. At launch it is the main source of content, since there are no creators yet.

Pipeline: Discover → Capture → Analyze → Score → Publish → Recrawl.

1. Discover: daily scans of Product Hunt, Show HN, App Store and Google Play charts and editors' picks, Awwwards, SiteInspire, YC launches, design accounts on X, user submissions and zero-result searches. Each candidate gets a priority from popularity and category gaps.
2. Capture, web: Playwright workers map public pages from the sitemap and navigation, screenshot at 390, 768 and 1440px in light and dark mode, and record short videos of key interactions. Sign-up flows use test accounts the team owns, within each app's terms.
3. Capture, mobile: Android Emulator and iOS Simulator workers or a device cloud install the app, walk onboarding and main tabs with a scripted agent, and screenshot each screen.
4. Analyze: for web, read computed CSS for exact palette, fonts, type scale, spacing, radius, shadows and components; for mobile, a vision model estimates them. Output: a draft design system per app, plus screen type, UI elements, flows, OCR text and embeddings per screen.
5. Score: the taste checker and curator rubric model score each screen; low scores stay as reference, never featured.
6. Publish: screens and app pages publish with the "auto-captured" label; systems and featured patterns wait for curators.
7. Recrawl: top apps weekly, others monthly; visual diffs detect redesigns, keep the old version in app history and trigger a Redesign watch post.

Launch target: 100 apps, about 5,000 screens and 300 flows across web, iOS and Android, starting with this seed list: Linear, Notion, Things, Raycast, Stripe, Mercury, Revolut, Robinhood, Claude, ChatGPT, Perplexity, Arc, Airbnb, Shopify, Uber, Instagram, Threads, Discord, Vercel, GitHub, Supabase, Headspace, Strava, Duolingo.

Infrastructure: one job queue (Redis), idempotent jobs with retries and a dead-letter queue, Playwright workers on Fly.io that scale with the queue, emulator workers on a dedicated machine or device cloud, images in Cloudflare R2 or Supabase Storage, and an /admin dashboard for queue, failures, coverage, accuracy and cost.

Rules: respect robots.txt and rate limits, never bypass paywalls or logins we don't own, credit every app, honor takedowns within 48 hours.

## 22. MCP server and API (Rust)

One small Rust service at mcp.1press.com serves the MCP, the public REST API and fast search. It is separate from the website so it stays robust and nearly free to run.

| MCP tool | Returns |
| --- | --- |
| search\_screens(query, filters) | Matching screens with app, type, thumbnail, credit |
| search\_patterns(query, filters) | Curated patterns with why summary |
| get\_pattern(id) | Tokens, prompt, why points, credit, image URL |
| search\_systems(query) / get\_system(id, format) | A design system in the chosen export format |
| get\_my\_system() | The member's active workspace system |
| press(url, taste) | A Press my app result: score, marks, tokens, prompt |
| check\_taste(code) | Score, marks and fix prompt |
| get\_principle(slug) | A lesson summary |

- Stack: Rust, axum, the official rmcp SDK (streamable HTTP), sqlx on Postgres, tokio, moka in-memory cache.
- Auth: OAuth 2.1 for remote connectors, hashed API keys for developers, anonymous read access with a low rate limit.
- Every response includes credit and a link back to 1press; every call is logged as a pull, batched every few seconds.
- Read-only tools marked read-only; any write tool asks for confirmation.
- Deploy: a single small Docker image on Fly.io, two regions, scale to zero; health checks, structured logs, Sentry.
- Targets: p95 under 50 ms for get\_pattern, under 150 ms for search.
- REST mirror under /v1 with OpenAPI docs; setup guides for Claude, Claude Code, ChatGPT, Cursor, Windsurf, VS Code and Zed at /docs/mcp.

## 23. Distribution: skills, connectors and apps

One Rust service powers every channel; each channel is a thin package on top.

| Channel | What we ship |
| --- | --- |
| Claude connectors directory | Remote MCP connector with OAuth, one-click add in Claude web, desktop and mobile |
| Claude Skills | A 1press skill: the taste standard, how to search and apply patterns, how to follow a design system |
| Claude Code plugin | The skill, MCP config and commands /1press-search, /1press-press, /1press-check |
| ChatGPT apps | An Apps SDK app on the same MCP with inline screen cards and Copy prompt |
| Cursor, Windsurf, VS Code, Zed | One-click MCP install links and directory listings |
| Gemini CLI and other agents | Extension or MCP config |
| Lovable, v0, Bolt, Replit | Integrations where supported, otherwise tuned Copy prompt variants |
| npm CLI | npx 1press: search, pull a system into a repo as tokens.css and CLAUDE.md, run the checker |
| Browser extension | Save any site to 1press and get its Taste DNA |
| Figma plugin (later) | Screens, tokens and systems into Figma |
| MCP registries | Listings in the official registry and community directories |

Listing needs: OAuth, privacy policy, terms, support email and logo at /about. Check each directory's current rules before submitting.

# Part D. Growth

## 24. Product-led growth

Every use of 1press spreads 1press; there is no sales team and little paid marketing.

1. Pull loop: pulled tokens files and CLAUDE.md exports carry a credit line linking to the system on 1press; teammates and open-source readers follow it.
2. Press loop: before and after cards from Press my app are shared on X, LinkedIn and Instagram, each linking to its result page.
3. Creator loop: creators share profiles, badges and pull counts with their audiences; more taste attracts builders, more pulls attract creators.
4. SEO loop: the Explorer adds hundreds of indexable pages a day (section 25).
5. Connector loop: listings in Claude, ChatGPT, Cursor and MCP registries bring users who never visit the site; every response links home.
6. Remix loop: forks of systems are published and credited, showing on the original's page.

Activation: value in under 60 seconds without sign-up (search, open, Copy prompt, or one press). Sign-up is asked only to save, follow, get an API key, or go past free limits.

Lifecycle email (Resend): welcome with MCP install, first-pull follow-up, weekly breakdown, creator milestones, monthly benchmark results. Every email has one link and one unsubscribe.

## 25. SEO

Goal: rank for what builders search when they need design help ("pricing page examples", "onboarding UI", "Linear design system", "dashboard design inspiration").

Page types and target searches:

| Page | Example URL | Target search |
| --- | --- | --- |
| Screen-type hub | /examples/pricing-page | pricing page examples, pricing page design |
| Screen type by category | /examples/pricing-page/fintech | fintech pricing page |
| UI element hub | /ui-elements/date-picker | date picker UI examples |
| Flow hub | /flows/type/onboarding | onboarding flow examples |
| App page | /a/linear | Linear UI, Linear design |
| App design system | /s/linear-inspired | Linear design system, Linear colors and fonts |
| Taste DNA | /dna/stripe.com | Stripe colors, Stripe font |
| Compare | /compare/linear-vs-jira | Linear vs Jira UI |
| Lesson | /learn/foundations/visual-hierarchy | visual hierarchy in UI design |
| Glossary | /glossary/gestalt-principles | Gestalt principles UI |

Technical SEO:

- Every public page server-rendered or statically generated, revalidated when its data changes; clean, stable, lowercase URLs.
- Unique title and meta description from templates with real data ("42 pricing page examples from Stripe, Linear and more").
- Structured data: ImageObject and CreativeWork for screens and patterns, BreadcrumbList everywhere, Article for lessons and weekly issues, Person for creators, SoftwareApplication for app pages, FAQPage only where a real FAQ exists.
- XML sitemaps split by type (screens, apps, hubs, lessons) with lastmod, regenerated daily; image sitemaps for screenshots.
- Descriptive alt text on every screenshot from the AI tags ("Linear settings page with sidebar navigation and toggle list").
- Open Graph and Twitter images generated per page.
- Canonical tags so filtered and sorted views point to their hub; noindex on search results, account pages and thin pages with fewer than 6 items.
- Internal linking: every screen links to its app, type hub, element hubs and related lessons; hubs link to each other; breadcrumbs on all pages.
- Core Web Vitals within the budgets in section 31.
- robots.txt allows public pages and blocks /me, /curate, /admin and /api.

Content:

- Each hub opens with a short written intro by a curator: what makes this screen type good, with 3 annotated best examples. Never auto-generated filler.
- Weekly breakdowns and the monthly benchmark report as linkable articles.
- Annual State of Taste report from Explorer data, built for press coverage and backlinks.
- Search Console and Ahrefs or similar to track rankings; zero-traffic hubs reviewed monthly.
- International (later): English first; localized hubs once traffic shows demand.

## 26. Viral moments and launch

- Press my app before and after cards (section 12).
- Taste DNA cards for any website, shared as "What's the taste of stripe.com?"
- Roast mode results.
- Creator badges: "Pulled 12,400 times on 1press".
- Taste Wrapped: a yearly recap for creators and builders.
- AI taste leaderboard at /benchmark: each month Claude, GPT, Gemini and others build the same 20 screens with and without 1press; blind community votes rank them.
- Redesign watch: automatic posts when a top app redesigns.

Launch plan:

1. Four weeks building in public: daily Taste DNA cards and Redesign watch posts.
2. Private beta with 50 invited designers and 200 indie builders; collect the best before and afters.
3. Launch day: Product Hunt, Show HN and X with the Press my app demo and the first leaderboard.
4. Following week: community before and afters; connector listings in Claude, ChatGPT and Cursor.

## 27. Analytics

- PostHog for events and funnels; the pulls table is the source of truth for creator stats.
- Funnel: visit, search or press, pattern view, pull, sign-up, return in week 2.
- Dashboards in /admin: metrics from section 2, search quality, Explorer coverage and cost, AI spend, Press my app volume and share rate.

# Part E. Engineering

## 28. Architecture

| Layer | Choice |
| --- | --- |
| Website | Next.js App Router, TypeScript, server components by default, deployed on Vercel |
| Styling | CSS Modules plus one tokens.css of CSS custom properties. No Tailwind or utility frameworks in the 1press codebase |
| UI primitives | Radix UI unstyled primitives (menus, dialogs, tooltips) styled with our CSS |
| Database and auth | Supabase: Postgres with pgvector, row-level security, Auth (email magic link, Google, GitHub) |
| Images | Cloudflare R2 or Supabase Storage behind an image CDN; WebP thumbnails at fixed sizes |
| Fast API, search, MCP | Rust service (section 22) on Fly.io |
| Explorer and Press workers | Node and Playwright workers on Fly.io, one Redis job queue (Upstash) |
| AI | Claude API: cheap model for tagging, strong model for review, Press my app and brand builder |
| Email | Resend with React Email templates |
| Observability | Sentry (errors), PostHog (product), Vercel Speed Insights, uptime monitor and /status page |
| Repo | pnpm workspaces with Turborepo: apps/web, apps/workers, services/mcp (Rust), packages/db, packages/ui, packages/taste, e2e, docs |
| Backups | Supabase daily backups plus weekly export to R2; tested restore each month |

## 29. Data model

Supabase Postgres; row-level security on every table; created\_at and updated\_at everywhere.

| Table | Key columns |
| --- | --- |
| profiles | id, handle, name, avatar\_url, bio, links, role (member, creator, curator, admin), specialties, badges |
| creator\_applications | profile\_id, portfolio\_url, note, status, reviewer\_id |
| apps | id, slug, name, url, category, platforms, logo\_url, credit\_name, credit\_url, claimed\_by |
| app\_versions | app\_id, captured\_at, design\_system jsonb, diff\_summary |
| screens | id, app\_id, app\_version\_id, platform, screen\_type, image\_url, width, height, ocr\_text, ui\_elements, colors, image\_embedding, text\_embedding, taste\_score, source, status, captured\_at |
| flows | id, app\_id, name, flow\_type, screen\_ids (ordered), step\_notes |
| element\_crops | screen\_id, element\_type, bbox, image\_url, embedding |
| patterns | id, slug, screen\_id, creator\_id, title, tokens, prompt, prompt\_variants, why (points with principle slugs), rubric scores, status, featured\_at |
| systems / system\_versions | owner, creator, visibility, forked\_from; version, tokens, components, rules, prompt |
| brands | owner\_id, brief, taste\_pick\_ids, palette, type, logo\_svgs, voice, system\_id |
| presses | user\_id, input\_url or upload\_url, input\_hash, taste\_id, score, marks, before\_url, after\_url, prompt, public, cost\_cents |
| checks | user\_id, input\_hash, score, marks, public |
| pulls | item\_type, item\_id, version\_id, creator\_id, user\_id, source (copy, mcp, api, export, ai\_app), client (claude, chatgpt, cursor…), created\_at |
| saves, votes, follows | user\_id with item or creator ids |
| collections / collection\_items | owner, title, visibility; items with position |
| comments, reports | threaded comments with status; reports with reason and status |
| submissions | user\_id, url, screenshots, note, status, reviewer\_id, reason |
| taxonomy | kind (screen\_type, ui\_element, flow\_type, style, category), slug, name, parent\_id |
| lessons / lesson\_progress / drills | MDX lessons with tracks, quizzes and pattern links; progress; drill pairs and answers |
| weekly\_issues | number, slug, title, app\_id, author\_id, body, published\_at |
| benchmark\_runs / benchmark\_votes | model, brief, with\_1press, image\_url; voter, pair, choice |
| explorer\_jobs | app\_id, stage, status, attempts, cost\_cents, error, timings |
| search\_queries | query, filters, result\_count, clicked\_id |
| api\_keys / oauth\_clients / oauth\_tokens | hashed secrets, scopes, expiry, last\_used |
| notifications, tool\_saves | user-scoped records |
| takedown\_requests | contact, url, item\_id, reason, status, resolved\_at |

Views: item\_stats, creator\_stats, trending\_items. RLS: visitors read published items; members write their own rows; only curators approve; only admins change roles.

## 30. 1press design system (Apple-style minimalism)

Minimal, product-first, Apple-like. White by default; dark only when the reader picks it. Section 43b supersedes older Fly/coral looks. Library structure still follows Mobbin (section 43): wide search, underline tabs, screenshot card grids — never Mobbin's brand, copy or images.

| Token | Light | Dark |
| --- | --- | --- |
| Canvas | #ffffff | #000000 |
| Band / sunk surface | #f5f5f7 | #1d1d1f |
| Surface (cards, panels) | #ffffff | #1d1d1f |
| Ink (text) | #1d1d1f | #f5f5f7 |
| Muted text | #6e6e73 | #a1a1a6 |
| Line | #d2d2d7 | #424245 |
| Accent (primary pills) | #0071e3 | #2997ff |
| Accent ink (links) | #0066cc | #2997ff |
| Accent soft (selected) | #e8f2ff | #1a2a3a |
| Success / warning / danger | #1a7f4e / #a8650a / #c4332b | #3fc28a / #e0a84a / #ef6b62 |

- Type: system SF stack (`-apple-system`, SF Pro, Inter fallback) for everything. Big bold centred headlines with tight tracking; 17px body; 13–14px muted metadata. No serif display. Code in SF Mono / JetBrains Mono.
- Shape: 18px radii on cards, pill primary buttons (blue), thin translucent 48px nav with 13px links. Soft shadows only on floating layers.
- Layout: generous whitespace, 4px grid, library grids edge to edge. Imagery is the product itself: real library screens like a device lineup. No decorative illustrations, coral, grain or gradient bands on product surfaces.
- Components: sticky minimal top bar with prominent search, screenshot cards on sunk mats, underline tabs, grey pill chips (selected = ink/blue pill), code blocks with copy, toasts, dialogs, skeleton loaders.
- Motion: one purposeful moment per interaction; 150–250 ms ease-out; respects reduced motion.
- Accessibility: all text pairs at 4.5:1 or better; focus rings in accent; 44px targets.

## 31. Speed and performance

- Budgets: first load under 1 s on 4G, LCP under 1.5 s, INP under 100 ms, CLS under 0.05, under 100 KB JavaScript on first load for library and pattern pages.
- Static generation with revalidation at the edge for all public pages; client JavaScript only for search, copy, tools, studio and Press.
- Responsive WebP images with blurred placeholders and fixed aspect ratios; virtualized library grid with prefetched next page.
- Prefetch links on hover and in view; optimistic UI for save, vote and copy.
- Self-hosted, subset, preloaded fonts with matched fallbacks.
- Lighthouse and Speed Insights in CI; a pull request that breaks a budget fails.

## 32. Security, privacy and legal

- RLS on every table; service keys only on servers; API keys and tokens hashed.
- URL fetching (Press my app, checker, Taste DNA): public http(s) only, private IP ranges and metadata endpoints blocked, sandboxed browsers with no secrets, time and size limits.
- Rate limits on auth, submit, comment, press, check, MCP and API.
- Privacy: pasted code not stored unless shared; GDPR export and delete-my-account; cookie-light analytics.
- Legal pages: terms, privacy, credit guidelines, takedown process, registered DMCA agent.
- Brand safety: credit every source, reprints labeled "inspired by", no logos in reprints, exact tokens shown for study with credit.

## 33. Cost controls

- Track cost per press, per Explorer app and per AI call in the database.
- Cache Press results by URL and taste; cache search and MCP responses.
- Daily free press limit per visitor; global daily AI budget with fallback to cached results; alert at 80%.
- Recrawl frequency by popularity; cheap models for tagging, strong models only where quality is visible.
- Free tiers first: Vercel, Supabase, Fly.io, Upstash, R2, Resend, PostHog, Sentry.

# Part F. Execution

## 34. Build phases

Each phase ends with working, deployed software that passes the self-check loop.

| # | Phase | Delivers | Done when |
| --- | --- | --- | --- |
| 1 | Wedge | Repo, design system (section 30), Supabase schema and RLS, home, library, screen, flow, pattern and app pages, search with filters, Copy prompt with pulls, Rust MCP and API, curator queue, capture and tagging pipeline, first 20 apps, deploy | A visitor finds a great pricing page in under 10 seconds and pulls it into Claude Code through the MCP |
| 2 | Press my app | URL or screenshot in, score, reprint, before and after slider, share card, /r and /dna pages | A press returns in under 30 seconds and the share card renders correctly on X |
| 3 | Benchmark | Monthly runs, blind voting, /benchmark | First leaderboard published with 20 briefs |
| 4 | Explorer at scale | Discover, mobile capture, recrawl, redesign watch, admin dashboard | 100 apps, about 5,000 screens, under 10% capture failures |
| 5 | SEO | Hubs, sitemaps, structured data, OG images, curator intros | All hub types live and indexed; no Search Console errors |
| 6 | Creators | Profiles, studio, applications, analytics, claiming, notifications | An invited designer publishes a system and sees pulls |
| 7 | Distribution | OAuth, Claude connector, skill, Code plugin, ChatGPT app, editor links, npm CLI, extension | 1press works inside Claude, ChatGPT and Cursor |
| 8 | Tools and learn | All free tools, exporter, roast mode, tracks, drills, glossary | Every tool exports tokens and a prompt |
| 9 | Community | Votes, comments, collections, trending, weekly email | First weekly breakdown sent |
| 10 | Brand builder | Brief to brand and design system, exports, MCP connection | A founder goes from brief to a working system in 15 minutes |

Pricing is decided after phase 10 from usage data.

## 35. Claude Code skills and tools

| Area | Skill or tool | Use |
| --- | --- | --- |
| Every page | frontend-design (anthropics/skills) | First drafts without the template look |
| UI review | Web Interface Guidelines (Vercel agent skills) | Accessibility and UI review after each page |
| Next.js | react-best-practices (Vercel agent skills) | React and Next.js performance rules |
| Database | Supabase agent skills and Supabase MCP | Migrations, RLS, pgvector |
| Hosting | Vercel MCP and flyctl | Deploys, env vars, logs |
| Capture and tests | Playwright MCP, webapp-testing (anthropics/skills) | Screenshots, flows, end-to-end tests |
| MCP server | mcp-builder (anthropics/skills) | Designing the 1press MCP tools |
| AI features | Claude API skill (anthropics/skills) | Tagging, Press my app, brand builder |
| Brand outputs | brand-guidelines, canvas-design (anthropics/skills) | Brand sheets, illustration briefs |
| Ops | Sentry MCP, PostHog MCP, Resend MCP | Errors, analytics, email |
| Own skills | skill-creator (anthropics/skills) | Write a 1press taste-standard skill and a capture-and-tag skill first |

Check each repository's current name before installing.

## 36. Execution guide for Claude Code

Operating rules:

- This file (CLAUDE.md) is the only source of truth.
- Work autonomously; never stop to ask. Choose sensible defaults and record them in docs/DECISIONS.md.
- Build phases in the order of section 34; never start a phase before the previous one passes its done-when test and the self-check loop.
- Missing keys: build behind a feature flag with a mock, list it in docs/SETUP.md, continue.
- No Tailwind. CSS Modules and tokens.css only; follow section 30 exactly.
- Commit after every working task; tag each phase.

Self-check loop after every task:

1. TypeScript strict, ESLint and Prettier with zero errors; cargo test, clippy and rustfmt for Rust.
2. Vitest unit tests for logic (taste rules, ranking, token extraction, trending); every new function gets a test.
3. Fresh local Supabase: migrations, seed, RLS tests.
4. Playwright end-to-end tests for every core journey: search, open, Copy prompt logs a pull, press, sign up, submit, approve, publish, MCP call.
5. Screenshots of every changed page at 390, 768 and 1440px in light and dark; review against section 30 and the taste standard; fix anything generic or broken.
6. axe accessibility checks with zero serious issues; keyboard-only run.
7. Lighthouse against section 31 budgets.
8. Production build with no user-facing warnings.

Fix causes, not tests. After three failed attempts on one issue, log it in docs/IMPROVEMENTS.md, stub it safely, move on.

Improving while building: after each phase, review as a demanding senior designer and engineer, list the 5 weakest things, fix the top 3, log the rest. Add a taste rule and test whenever a new kind of design problem appears. Refactor duplication before the next phase.

After launch: GitHub Actions run the loop on every push; Vercel previews per branch; a nightly job runs end-to-end tests and the taste checker against production and opens issues for regressions; alerts on errors, Explorer failures and AI budget.

## 37. Pre-flight and master prompt

Pre-flight, about 15 minutes before starting:

- [ ] Empty GitHub repo; Vercel linked to it; 1press.com pointed at Vercel
- [ ] Supabase project: URL, anon key, service role key, database URL
- [ ] Fly.io account and token; Upstash Redis URL and token; Cloudflare R2 bucket and keys
- [ ] Anthropic API key
- [ ] Resend, PostHog and Sentry keys (optional on day one)
- [ ] Skills and MCP servers from section 35 installed in Claude Code
- [ ] Keys in a .env file in the project folder; this file saved as CLAUDE.md

Master prompt, pasted into Claude Code in that folder:

```markdown
You are the founding engineering team of 1press. CLAUDE.md is the complete product spec and the only source of truth. Build the entire product, phase by phase in the order of section 34, to the quality bar in sections 5, 30, 31 and 32.

1. Plan. Read all of CLAUDE.md. Write docs/PLAN.md with every phase broken into tasks under 2 hours, each with acceptance criteria and the test that proves it. Write docs/PROGRESS.md as a checklist of those tasks and docs/DECISIONS.md for every default you choose.
2. Resume. At the start of every session, and whenever told "continue", read docs/PROGRESS.md and pick up at the first unchecked task.
3. Parallelize. For each phase, use subagents for independent workstreams (web UI, database and RLS, Rust service, workers, tests). Give each the relevant sections. You integrate and own quality.
4. Never stop to ask. Choose sensible defaults, record them, continue. Missing keys: mock behind a feature flag, list in docs/SETUP.md.
5. Self-check after every task with the full loop in section 36. Fix causes, not tests. After 3 failed attempts, log in docs/IMPROVEMENTS.md, stub safely, move on.
6. Design. Use the frontend-design skill for every page. No Tailwind: CSS Modules and tokens.css from section 30. Screenshot every page and fix anything that looks generic.
7. Keep the dev server running on port 3000 at all times and write the page you are working on to docs/LIVE_URL; run.sh screenshots it every 15 seconds for the time capsule. Commit small and often (after every working edit) and push after every task; tag each phase; keep PROGRESS.md and CHANGELOG.md current. After every task, update the live preview and record a time machine step as described in section 40.
8. Phase gate. A phase is done only when its done-when test in section 34 passes, the loop is green, and a senior designer and engineer review has fixed the top 3 weaknesses. Then start the next phase immediately.
9. Context. Keep notes in docs/, not in conversation. Before context fills, write exact next steps in PROGRESS.md.
10. Finish. Write docs/REPORT.md: what was built, what is mocked and why, env vars needed, deploy steps, top 10 improvements, and links to the live preview, the time machine and the full build time-lapse.

Start with step 1 now.
```

Fully unattended run (no human input from start to finish):

Put four files in the empty folder: CLAUDE.md (this file), MASTER\_PROMPT.md (the prompt above), .env (the keys) and run.sh (below). Then run: bash run.sh. The script starts a 15-second screenshot loop and Claude Code headless with the master prompt; every time a session ends it starts a fresh one with "continue" until docs/REPORT.md exists.

```bash
#!/usr/bin/env bash
# run.sh: build 1press end to end with no human input,
# and screenshot the site every 15 seconds for the time capsule.
set -u
cd "$(dirname "$0")"
mkdir -p docs logs timemachine/frames
npx -y playwright@1.49.1 install --with-deps chromium > logs/playwright-install.log 2>&1

capture() {
  last=""
  while [ ! -f docs/REPORT.md ]; do
    url="http://localhost:3000"
    [ -s docs/LIVE_URL ] && url="$(head -n1 docs/LIVE_URL)"
    f="timemachine/frames/$(date -u +%Y%m%dT%H%M%SZ).png"
    if npx -y playwright@1.49.1 screenshot --viewport-size=1280,800 --wait-for-timeout=800 "$url" "$f" > /dev/null 2>&1; then
      h="$(md5sum "$f" | cut -d' ' -f1)"
      if [ "$h" = "$last" ]; then rm -f "$f"; else last="$h"; echo "$f $url" >> timemachine/frames/index.txt; fi
    fi
    sleep 15
  done
}
capture &
CAP=$!
trap 'kill $CAP 2>/dev/null' EXIT

if [ ! -f docs/PROGRESS.md ]; then
  claude -p "$(cat MASTER_PROMPT.md)" --dangerously-skip-permissions > logs/session-0.log 2>&1
fi
i=$(ls logs/session-*.log 2>/dev/null | wc -l | tr -d ' ')
until [ -f docs/REPORT.md ]; do
  claude -p "continue: read docs/PROGRESS.md and keep building until every phase in section 34 is done and docs/REPORT.md is written. You are the main lane: follow CLAUDE.md section 41 (merge lane/* branches after every task). Keep the open-source skill, MCP docs and CONTRIBUTING.md current. Keep the dev server on port 3000 and docs/LIVE_URL current." --dangerously-skip-permissions > "logs/session-$i.log" 2>&1
  i=$((i+1))
  sleep 10
  if [ "$i" -gt 300 ]; then echo "stopped after 300 sessions"; break; fi
done

# final time-lapse of every frame, 10 frames per second
if command -v ffmpeg > /dev/null && ls timemachine/frames/*.png > /dev/null 2>&1; then
  ffmpeg -y -framerate 10 -pattern_type glob -i 'timemachine/frames/*.png' \
    -vf "scale=1280:-2,format=yuv420p" -c:v libx264 -preset veryfast timemachine/full-build.mp4 > logs/timelapse.log 2>&1
fi
echo "1press build finished. See docs/REPORT.md and timemachine/full-build.mp4"
```

Safety for an unattended run:

- Skipping permission prompts lets Claude Code run any command, so run it only in a fresh cloud VM or container that holds nothing but this project, never on your personal computer.
- Use API keys created only for 1press, and set a monthly spending limit in the Anthropic console and on every cloud account before starting.
- The 300-session cap stops runaway loops; logs in logs/ show what happened.
- Human-only tasks (section 39) happen before the run (accounts and keys) or after it (directory submissions, legal review, inviting designers).

## 38. Risks and fixes

| Risk | Fix |
| --- | --- |
| Scope too big; everything mediocre | Strict phase order; the wedge must be loved before anything else |
| No proof it improves AI output | Monthly public benchmark with blind votes |
| The website isn't where builders work | MCP, skill and connectors treated as the main product |
| Brand cloning and IP | Credit, "inspired by" systems, no logos in reprints, takedown process, DMCA agent |
| Auto-publishing errors | Auto-captured label, confidence thresholds, daily spot checks |
| Creator cold start | Launch on real apps; invite 50 designers; founding badges |
| Taste drift from popularity | Curators and rubric decide what is featured |
| AI and crawl costs | Cost tracking, caching, budgets, cheap models for tagging |
| URL fetching abuse | Sandboxed fetching with private ranges blocked |
| Copycats | Data moat, speed, creator relationships, benchmark |

## 39. Founder decisions and human-only work

Decisions made (Claude Code follows these):

| Decision | Choice | Upgrade later |
| --- | --- | --- |
| Headline font | Fraunces at weight 500 (free, soft serif close to Fly.io's feel) | License Mackinac once there are paying users |
| Brand colors | Exactly as section 30, violet #5b45e0 | Tune after the illustrator's first drafts |
| Illustrations | Claude Code draws simple navy and violet line SVGs: a small printing press mascot, an empty state, an error, and the press roller | Commission one illustrator for the mascot and 10 spot illustrations before launch day |
| Mobile capture | Web only in phases 1 to 3; in phase 4 one Mac mini runs iOS Simulator and Android Emulator | A device cloud only if volume outgrows one machine |
| Free press limit | 3 a day without sign-up, 10 with a free account | Raise once costs are known |
| First curators | Dennis plus 2 invited designers | Grow to 5 to 10 with the creator program |
| First 50 designers to invite | 20 product designers at companies on the seed list, 15 independent designers with strong followings on X or LinkedIn, 15 design engineers who ship with AI | Open applications after launch |
| Name style | Always "1press" in lowercase, spoken "one press" | None |
| Launch apps | The 24 apps in section 21, then the Explorer adds the rest | None |
| Pricing | Free for everything until after phase 10 | Decide from usage data |

Human-only tasks:

- Create accounts and keys (section 37); register the DMCA agent; review terms and privacy with a lawyer.
- Invite designers and curators; write the first curator hub intros and weekly breakdowns.
- Submit to the Claude, ChatGPT, Cursor and MCP directories; launch on Product Hunt and Show HN.
- Watch the first users: 10 recorded sessions of builders using Press my app and the MCP before launch.

## 40. Live preview and build time machine

The founder can watch 1press being built live, and replay every step of the build afterwards like a time machine.

Live preview:

- Push to GitHub after every task; Vercel builds a preview URL for each commit, and the main branch deploys to staging.1press.com.
- The latest preview URL is written at the top of docs/PROGRESS.md and in docs/LIVE.md, with the time it was updated.
- Without Vercel keys: run the production build on the build machine and expose it with a Cloudflare tunnel; write that URL to docs/LIVE.md.

Time machine (recorded after every task):

- A Playwright script screenshots the key pages (home, library, pattern, Press my app, systems, plus any page the task changed) at 1440 and 390px.
- Each step is saved in timemachine/\<timestamp>-\<task-id>/ with a meta.json: commit hash, phase, task, what changed and why in 2 to 3 sentences, files touched, test results, Lighthouse scores, taste score and the preview URL for that commit.
- Screenshots are WebP; if the folder passes 500 MB, move images to R2 and keep meta.json in the repo.

Time capsule (every change, not only every task):

- Claude Code commits small and often, after every working edit, so the history shows the real iteration.
- Every 15 seconds, from the first minute to the last, run.sh takes a screenshot of the running site (the URL in docs/LIVE_URL, else http://localhost:3000) and skips frames identical to the last one. This runs outside Claude Code, so it never depends on Claude Code remembering to do it.
- Claude Code keeps the dev server running on port 3000 for the whole build, and writes the page it is working on to docs/LIVE_URL (for example http://localhost:3000/library), so the capture follows the work.
- Each frame is a PNG (1280x800) in timemachine/frames/, named by time; index.txt lists each frame with its URL. After each task, Claude Code adds the commit hash and a one-line note of the edit to that task's frames in timemachine/frames/notes.json, for playback captions.
- The per-task steps above stay as milestones; frames fill in everything between them.
- Playback on /timemachine: a play button runs every frame in order at 1x, 10x or 60x, so any page can be watched taking shape edit by edit, with milestones marked on the scrubber.
- The whole-build time-lapse uses every frame, sped up to a few minutes, captioned with the phase and task on screen.

Timeline page at /timemachine:

- Every step in order, with a slider to scrub through the build over time.
- Side-by-side before and after for any two steps, with a pixel-difference overlay.
- Filters by phase and page; each step links to its commit diff, its preview URL and its entries in DECISIONS.md and IMPROVEMENTS.md.
- Public on staging; staff-only and noindex in production.

Time-lapse videos:

- At the end of each phase, ffmpeg stitches that phase's screenshots into a short MP4 (timemachine/phase-N.mp4); at the end of the build, one video for the whole build.
- The full build time-lapse doubles as build-in-public launch content (section 26).

Claude Code installs ffmpeg and cloudflared on the build machine if they are missing.

## 41. Parallel build (overrides the strict phase order in sections 34 and 36)

The founder asked for speed, so the build runs as parallel Claude Code loops. Each loop is a "lane" with its own git worktree and branch. This section overrides "never start a phase before the previous one passes" for lanes; quality bars and the self-check loop still apply.

| Lane | Worktree | Branch | Dev port | Owns |
| --- | --- | --- | --- | --- |
| main (integrator) | ~/1press | main | 3000 | P1-01 to P1-13, P1-24 to P1-37, phase 5 (SEO), merging lanes, open-source packaging (skill, MCP docs, CONTRIBUTING), every phase gate re-check after merge, Finish (F-01, F-02) |
| engine | ~/1press-lanes/engine | lane/engine | 3001 | P1-14 to P1-18, phase 4 (Explorer) |
| mcp | ~/1press-lanes/mcp | lane/mcp | 3002 | P1-19 to P1-23, P2-10, phase 7 (Distribution); also skill packaging when run-skill.sh runs |
| press | ~/1press-lanes/press | lane/press | 3003 | Phase 2 (except P2-10), phase 3 (Benchmark) |
| tools | ~/1press-lanes/tools | lane/tools | 3004 | Phase 8 (Tools and Learn) |
| community | ~/1press-lanes/community | lane/community | 3005 | Phases 6, 9 and 10 |
| design | ~/1press-lanes/design | lane/design | 3006 | Sections 43 / 43a / 43b visual system applied across pages |
| sources | ~/1press-lanes/sources | lane/sources | 3007 | Section 45 OpenRouter-for-design providers, /sources, adapters |

Every task in docs/PROGRESS.md carries "[lane: X]"; untagged tasks belong to main. Only work on tasks your lane owns.

Rules for every lane except main:

- Your checklist is docs/lanes/<lane>.md (copy your tasks from PROGRESS.md on first run). Tick tasks there, never in docs/PROGRESS.md, so branches don't conflict. Keep notes, decisions and next steps for your lane in that file too; add decisions to docs/DECISIONS.md only with IDs prefixed by your lane (e.g. D-engine-03).
- Before each task: `git merge --no-edit main` to pick up the shared foundation. Commit small and often on your branch. Push only if an origin remote exists.
- Stay in your own space: your routes under apps/web/app (one folder per route you own), your own packages or files under apps/workers, services/mcp, packages/*/src/<your-area>. Do not edit shared files (root layout, tokens.css, global nav, root package.json, eslint and tsconfig bases, existing migrations). If you need a shared change, write it as a request in docs/lanes/requests.md under your lane and build behind a local stub until main lands it.
- Database: add new migration files only, never edit existing ones; name them `<UTC timestamp>_<lane>_<what>.sql`.
- Dependencies: add them only to the package.json of the app or package you own.
- Run your own dev server on your lane's port, never on 3000. Do not write docs/LIVE_URL (main owns it).
- Self-check loop from section 36 still runs on what you changed. Your lane's phase gate (e.g. P2-11) is yours to pass on your branch; main re-checks it after merging.
- When every task you own is ticked, write docs/lanes/<lane>.DONE with a short summary, commit it, and stop.

Rules for main:

- After every task: for each lane branch (lane/engine, lane/mcp, lane/press, lane/tools, lane/community, lane/design, lane/sources), run `git merge --no-edit lane/<name>`, fix conflicts, run typecheck and tests, commit. Then tick merged lane tasks in docs/PROGRESS.md (read docs/lanes/<lane>.md on main).
- Handle docs/lanes/requests.md early: shared shell, tokens, nav and layout changes the lanes need come first.
- Build the shared web shell (P1-04 to P1-07) before anything else, so the UI lanes inherit it quickly.
- Keep the open-source surface ready: `skills/1press`, Claude plugin/marketplace files, `/docs/mcp`, `/docs/api`, `/docs/cli`, `/docs/skills`, CONTRIBUTING.md and a clear README install path. Other developers must be able to use the MCP and Skill without private docs.
- Keep the dev server on port 3000 and docs/LIVE_URL current.
- Write docs/REPORT.md only after docs/lanes/{engine,mcp,press,tools,community,design,sources}.DONE (and skill.DONE when section 44 applies) are on main, every phase gate passes after merge, and your own tasks are done.

## 42. Iteration after the build

The founder wants the product iterated, not just finished. Once docs/REPORT.md exists and all lanes are DONE, run improvement rounds on main, one round per session, up to 10 rounds:

1. Screenshot every public page at 390 and 1440px in light and dark; run the full self-check loop (section 36), Lighthouse and axe.
2. Use the product as each user in section 3 would: find a pricing page and pull it through the MCP, press a real public site, check some code, fork a system, finish a lesson. Time each against section 2 and 34 targets.
3. Review as a demanding senior designer and engineer against sections 5, 30 and 31. List the 10 weakest things, fix the top 5 (causes, not symptoms), commit after each fix, and log the rest in docs/IMPROVEMENTS.md.
4. Write docs/iterations/round-N.md: what you found, what you fixed, before and after screenshots, scores before and after. Update docs/REPORT.md and the time machine.

Stop early and write docs/iterations/DONE if a round finds nothing worth fixing above "nit" level.

## 43. Style reference (owner request)

The owner points to https://mobbin.com as the reference for visual style. Take the feel, not the brand or assets:
- a calm white (and true dark) canvas, lots of whitespace, very little chrome
- content first: big grids of screenshot cards with soft rounded corners and thin hairline borders, no heavy shadows
- one neutral sans (Inter-like), tight headings, small grey metadata text
- black pill primary buttons, quiet secondary buttons, pill filter chips and tabs
- a sticky, minimal top bar with a prominent search
- hover: a subtle lift or zoom on cards, nothing flashy

Every iteration round (section 42) judges pages against this reference and lists the gaps among its 10 weakest things. Don't copy Mobbin's logo, name, copy or images.

Section 43 is carried out by a sixth lane, `design` (port 3006, branch lane/design, run by run-design.sh). Main merges lane/design like the others and writes REPORT.md only after docs/lanes/design.DONE also exists. Reference screenshots of the style are in ~/1press/docs/design-ref/ (local only, not committed).

## 44. Skill and MCP (owner request)

The 1press Skill and MCP must beat every existing UI/UX skill on the market and work in all LLM clients (Claude Code, Claude.ai, ChatGPT, Cursor, VS Code/Copilot, Codex, Gemini CLI, Windsurf, any MCP client). A seventh lane, `skill` (branch lane/mcp, run-skill.sh), researches competitors, builds the portable Agent Skill plus a sharper MCP, and proves the win with a blind-judged eval in docs/skill/EVAL.md. Main merges lane/mcp as usual and writes REPORT.md only after docs/lanes/skill.DONE also exists.

### 43a. Update: Fly.io brand layer, white by default (owner, 2026-12-11)

The owner likes fly.io's illustration style and design system. The site is now WHITE BY DEFAULT; dark only when the reader picks it (no prefers-color-scheme switch). Two layers:
- Library and app surfaces keep the Mobbin structure from section 43 (wide search, index, underline tabs, card grid, detail pages).
- The brand layer follows section 30 and fly.io's feel: deep violet ink #241a47, coral primary pills #ff6f57, violet links, lavender tiles, Fraunces serif display heads (italic violet second line), grainy pastel gradient bands, and original hand-drawn ink-outline illustrations with character (balloon, floating islands of UI, the little press). Never reuse Fly.io artwork.
Approved reference: docs/design-ref/1press-after-fly-light.png and -dark.png (home page as committed).
Illustrations (2026-12-11): original hand-drawn set generated with Higgsfield lives in apps/web/public/illustrations/ on lane/design: hero.webp (light, transparent) and hero-night.webp (dark theme), mascot.webp (the little press), 404.webp, empty.webp (empty states), press.webp (Press my app), agents.webp (MCP / AI sections). Use them instead of the old SVG mascot everywhere; new ones must match this style (navy ink outlines, pastel lavender/pink/mint/cream fills, risograph grain, characters with dot eyes and rosy cheeks).

## 45. OpenRouter for design (owner vision, 2026-12-11)

1press is the OpenRouter for design: ONE search, API and MCP over every UI/UX reference on the internet. A builder or an agent asks once ("dark pricing page with yearly toggle") and gets the best answers across all sources, ranked, deduplicated, credited, with a link to each source. Sources are "providers"; 1press routes to them like OpenRouter routes to model providers.

Providers to index (each gets an adapter in apps/workers/src/sources/<provider>.ts with a common interface: discover, fetch metadata, normalize, link):
- Our own Explorer captures of real apps and sites (section 21): full screenshots, tokens, tags. This stays the core.
- Open sources we may store and show: open-source design systems and component libraries (shadcn/ui and its registry, Radix, Material, Fluent, Carbon, Primer, Polaris, Atlassian, GOV.UK, Ant, Chakra, Mantine, HeroUI, 21st.dev public registry, Untitled UI free, Tailwind UI free samples), Figma Community files with permissive licenses, GitHub UI repos with OSI licenses, Storybook public instances.
- Galleries and libraries (Mobbin, Refero, Page Flows, UI Sources, Godly, Land-book, Lapa Ninja, SaaS Landing Page, Landingfolio, One Page Love, Awwwards, SiteInspire, Dribbble, Behance, Screenlane, Collect UI, Muzli, Design Vault and others): index only what their terms and robots.txt allow, preferably through an official API, feed, sitemap or a partnership. Store title, tags, source URL and at most a small thumbnail where allowed; never rehost full images, never bypass logins or paywalls, never copy paid content. Results deep-link to the provider (with attribution and, later, partner/affiliate deals), exactly like OpenRouter sends traffic to the provider.
- Per-provider policy record in the database (providers table: name, url, access method, robots/terms status, what we may store, rate limit, last reviewed, contact). An adapter that has no "allowed" policy record does not run.

Routing and ranking: one normalized schema (item, platform, screen type, UI elements, flow, style, colors, source, license, quality score), hybrid search across providers, dedupe the same app/screen seen in several places (perceptual hash + URL), rank by taste score, freshness and provider trust; filters by provider and license; "open license only" toggle for agents that will copy code.

Surfaces: /sources (all providers with counts, access type and last sync), a provider filter in search, provider field in every MCP/API result, and a public status of every adapter. The MCP and Skill (section 44) search across all providers by default.

Built by an eighth lane, `sources` (worktree ~/1press-lanes/sources, branch lane/sources, port 3007, run by run-sources.sh). Main merges it like the others and writes REPORT.md only after docs/lanes/sources.DONE also exists.

### 43b. Update: Apple-style minimalism (owner, 2026-12-11; supersedes 43a and section 30's look)

The owner wants a minimalistic, Apple-like site. White by default (#ffffff and #f5f5f7 bands), dark optional (#000/#1d1d1f). Ink #1d1d1f, secondary #6e6e73, ONE blue for actions and links (#0071e3 pills, #0066cc links with ›). System SF font stack (-apple-system, SF Pro, Inter fallback), big bold centred headlines with tight tracking, 17px body, generous whitespace, 18px radii, thin translucent 48px nav with 13px links. Imagery is the product itself: real library screens shown like a device lineup. No illustrations, no serif, no coral, no decorative gradients or grain. Keep the Mobbin library structure (section 43) underneath. Approved reference: docs/design-ref/1press-after-apple-light.png (home as committed on lane/design).
