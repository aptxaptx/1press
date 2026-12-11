#!/usr/bin/env python3
"""Generate tests/fixtures/seed.sql: a small, realistic library for Rust tests and the golden search set.

Deterministic (uuid5 ids) so golden judgments can reference stable slugs. Run: python3 scripts/gen_seed.py
"""
import json, uuid, pathlib

NS = uuid.UUID("6f1d0c2e-1a55-4b7a-9d7e-1a2b3c4d5e6f")
def uid(*parts): return str(uuid.uuid5(NS, "/".join(parts)))
def q(s): return "null" if s is None else "'" + str(s).replace("'", "''") + "'"
def arr(xs): return "'{" + ",".join('"' + x.replace('"', '') + '"' for x in xs) + "}'"
def js(o): return q(json.dumps(o)) + "::jsonb"

APPS = {
 "linear": ("Linear", "productivity", "https://linear.app", ["web", "ios"]),
 "stripe": ("Stripe", "fintech", "https://stripe.com", ["web"]),
 "mercury": ("Mercury", "fintech", "https://mercury.com", ["web", "ios"]),
 "notion": ("Notion", "productivity", "https://notion.so", ["web", "ios", "android"]),
 "vercel": ("Vercel", "developer-tools", "https://vercel.com", ["web"]),
 "raycast": ("Raycast", "developer-tools", "https://raycast.com", ["web"]),
 "things": ("Things", "productivity", "https://culturedcode.com/things", ["ios"]),
 "arc": ("Arc", "browser", "https://arc.net", ["web"]),
 "revolut": ("Revolut", "fintech", "https://revolut.com", ["ios", "android"]),
 "duolingo": ("Duolingo", "education", "https://duolingo.com", ["ios", "android", "web"]),
 "headspace": ("Headspace", "health", "https://headspace.com", ["ios", "web"]),
 "supabase": ("Supabase", "developer-tools", "https://supabase.com", ["web"]),
 "github": ("GitHub", "developer-tools", "https://github.com", ["web"]),
 "perplexity": ("Perplexity", "ai", "https://perplexity.ai", ["web", "ios"]),
 "claude": ("Claude", "ai", "https://claude.ai", ["web", "ios"]),
 "strava": ("Strava", "health", "https://strava.com", ["ios", "android"]),
}

# (app, key, screen_type, platform, theme, title, summary, ui_elements, styles, colors, ocr, score)
S = [
 ("linear","pricing","pricing-page","web","dark","Linear pricing","Dark pricing page with three plan cards and a yearly billing toggle",["pricing-table","plan-card","toggle","navbar","button"],["minimal","dark"],["#08090a","#5e6ad2","#f7f8f8"],"Free Basic Business Enterprise billed yearly save 20% Get started",88),
 ("linear","issues","dashboard","web","dark","Linear issue list","Issue tracker list with sidebar navigation, filters and keyboard hints",["sidebar","table","filter","search-field","avatar"],["minimal","dark","dense"],["#08090a","#5e6ad2"],"My issues Backlog In progress Todo Filter Display",91),
 ("linear","settings","settings","web","dark","Linear workspace settings","Settings page with sidebar sections and toggle list",["sidebar","toggle","form","navbar"],["minimal","dark"],["#08090a","#f7f8f8"],"Workspace General Members Billing Notifications",86),
 ("linear","onboarding","onboarding","web","dark","Linear onboarding","Onboarding step choosing a theme with a progress indicator",["progress-bar","stepper","button","card"],["minimal","dark"],["#08090a","#5e6ad2"],"Choose your style Light Dark Continue Step 2 of 5",87),
 ("linear","signin","sign-in","web","dark","Linear log in","Centered sign in with Google, email and SAML options",["button","form","logo"],["minimal","dark"],["#08090a"],"Log in to Linear Continue with Google Continue with email",84),
 ("stripe","pricing","pricing-page","web","light","Stripe pricing","Light pricing page with integrated and customized plans and a fee calculator",["pricing-table","plan-card","navbar","button","tabs"],["gradient","editorial"],["#635bff","#0a2540","#ffffff"],"Pricing built for businesses of all sizes 2.9% + 30¢ per successful charge Contact sales",90),
 ("stripe","checkout","checkout","web","light","Stripe Checkout","Hosted checkout with card form, Apple Pay and order summary",["form","card-input","button","order-summary"],["minimal","light"],["#635bff","#ffffff","#1a1f36"],"Pay with card Email Card information Country Pay",93),
 ("stripe","dashboard","dashboard","web","light","Stripe dashboard home","Payments dashboard with revenue chart, balance and recent payments table",["chart","table","sidebar","card","search-field"],["light","dense"],["#635bff","#ffffff"],"Today Gross volume Net volume Payments Balances Payouts",89),
 ("stripe","docs","docs","web","light","Stripe docs","Documentation page with left nav, code samples and language tabs",["sidebar","code-block","tabs","search-field"],["light","editorial"],["#635bff","#0a2540"],"Accept a payment Build a payments page curl Node Python Ruby",88),
 ("mercury","dashboard","dashboard","web","light","Mercury accounts","Banking dashboard with balance, cash flow chart and transactions table",["chart","table","sidebar","card"],["minimal","light"],["#5266eb","#ffffff","#171721"],"Mercury balance Money in Money out Transactions Accounts",92),
 ("mercury","signup","sign-up","web","light","Mercury open account","Account application start with a short form and progress steps",["form","stepper","button","progress-bar"],["minimal","light"],["#5266eb","#ffffff"],"Open an account Business name Email Continue Step 1 of 4",85),
 ("mercury","transfer","payment","ios","light","Mercury send money","Send money flow with amount keypad and recipient card",["keypad","card","button","avatar"],["minimal","light"],["#5266eb","#ffffff"],"Send Recipient Amount Review transfer",86),
 ("mercury","pricing","pricing-page","web","light","Mercury pricing","Pricing page comparing Mercury, Plus and Pro with a monthly yearly switch",["pricing-table","plan-card","toggle","faq"],["minimal","light"],["#5266eb","#ffffff"],"Mercury Plus Pro billed annually monthly FAQ",87),
 ("notion","onboarding","onboarding","web","light","Notion onboarding","Onboarding asking how you plan to use Notion with selectable cards",["card","button","progress-bar"],["minimal","light","illustrated"],["#ffffff","#37352f"],"How are you planning to use Notion? For my team For personal use For school",88),
 ("notion","empty","empty-state","web","light","Notion empty page","Empty page with templates suggestions and illustration",["illustration","button","list"],["minimal","illustrated"],["#ffffff","#37352f"],"Untitled Press Enter to continue with an empty page or pick a template",80),
 ("notion","pricing","pricing-page","web","light","Notion pricing","Pricing page with four plans, a yearly toggle and comparison table",["pricing-table","plan-card","toggle","table"],["minimal","light"],["#ffffff","#37352f","#2383e2"],"Free Plus Business Enterprise Pay yearly save 20%",86),
 ("notion","mobile-home","home","ios","dark","Notion mobile home","Mobile home with recents, favorites and a bottom tab bar",["tab-bar","list","search-field"],["minimal","dark"],["#191919","#ffffff"],"Home Recents Favorites Private",82),
 ("vercel","dashboard","dashboard","web","dark","Vercel projects","Projects dashboard with deployment cards and activity feed",["card","search-field","navbar","avatar"],["minimal","dark","monochrome"],["#000000","#ffffff"],"Overview Projects Deployments Activity Add New",90),
 ("vercel","deploy","empty-state","web","dark","Vercel import project","Import Git repository empty state with clone template list",["list","button","search-field"],["minimal","dark","monochrome"],["#000000","#ffffff"],"Let's build something new Import Git Repository Clone Template",85),
 ("vercel","pricing","pricing-page","web","dark","Vercel pricing","Monochrome pricing page with Hobby, Pro and Enterprise",["pricing-table","plan-card","button","faq"],["minimal","dark","monochrome"],["#000000","#ffffff"],"Hobby Pro Enterprise Start Deploying Contact sales",86),
 ("raycast","landing","landing-page","web","dark","Raycast home","Dark landing page with command palette hero and glowing red accents",["command-palette","navbar","button","hero"],["dark","glow"],["#ff6363","#070708"],"Your shortcut to everything Download for Mac",85),
 ("raycast","store","search-results","web","dark","Raycast store","Extension store with search results grid",["search-field","card","grid"],["dark"],["#070708","#ff6363"],"Store Search extensions Install",83),
 ("raycast","pro","paywall","web","dark","Raycast Pro","Upgrade page for Pro with AI features and monthly yearly toggle",["plan-card","toggle","button"],["dark","glow"],["#070708","#ff6363"],"Raycast Pro billed yearly monthly Try for free",84),
 ("things","today","home","ios","light","Things Today","Today list with checkboxes, headings and a floating add button",["checkbox","list","fab"],["minimal","light"],["#ffffff","#1b6ef3"],"Today This Evening New To-Do",94),
 ("things","project","detail","ios","light","Things project","Project view with progress pie, headings and to-dos",["checkbox","list","progress-ring"],["minimal","light"],["#ffffff","#1b6ef3"],"Project Notes Headings When Deadline",92),
 ("things","onboarding","onboarding","ios","light","Things welcome","Welcome screens with illustrations and page dots",["page-control","button","illustration"],["minimal","illustrated"],["#ffffff","#1b6ef3"],"Welcome to Things Continue",88),
 ("arc","landing","landing-page","web","light","Arc home","Playful landing page with big type and colorful illustrations",["hero","button","navbar","illustration"],["playful","colorful","editorial"],["#fffcec","#3139fb","#ff5060"],"Arc is the Chrome replacement I've been waiting for Download Arc",87),
 ("arc","onboarding","onboarding","web","light","Arc onboarding","Onboarding choosing a theme color with a gradient picker",["color-picker","button","progress-bar"],["playful","gradient"],["#3139fb","#ff5060"],"Pick a color Continue",86),
 ("revolut","home","home","ios","dark","Revolut home","Banking home with balance card, quick actions and transactions",["card","list","tab-bar","button"],["dark","bold"],["#191c1f","#ffffff","#0666eb"],"Personal Accounts Add money Exchange Details Transactions",85),
 ("revolut","exchange","payment","ios","dark","Revolut exchange","Currency exchange with two amount fields and rate chart",["keypad","chart","button"],["dark"],["#191c1f","#0666eb"],"Exchange EUR USD Rate Exchange now",84),
 ("revolut","paywall","paywall","ios","light","Revolut Premium","Plan selection paywall with plan cards and monthly yearly switch",["plan-card","toggle","button","segmented-control"],["light","bold"],["#ffffff","#0666eb"],"Standard Plus Premium Metal Ultra Pay annually",83),
 ("duolingo","lesson","lesson","ios","light","Duolingo lesson","Lesson question with progress bar, word bank and check button",["progress-bar","button","illustration"],["playful","colorful","illustrated"],["#58cc02","#ffffff","#1cb0f6"],"Translate this sentence Check",90),
 ("duolingo","onboarding","onboarding","ios","light","Duolingo onboarding","Onboarding picking a language with mascot and progress bar",["progress-bar","list","illustration","button"],["playful","illustrated"],["#58cc02","#ffffff"],"What would you like to learn? Spanish French Japanese Continue",89),
 ("duolingo","streak","success","ios","light","Duolingo streak","Streak celebration with flame illustration and share button",["illustration","button"],["playful","colorful"],["#ff9600","#ffffff"],"day streak! Share Continue",86),
 ("duolingo","paywall","paywall","ios","light","Super Duolingo","Paywall with free trial timeline and yearly plan",["plan-card","button","timeline"],["playful","colorful"],["#58cc02","#ffffff"],"Try 2 weeks free Super Duolingo 12 months Monthly",85),
 ("headspace","home","home","ios","light","Headspace Today","Today tab with daily meditation card and orange illustrations",["card","tab-bar","illustration"],["illustrated","warm"],["#ff7e1d","#fff8ef"],"Today Your daily meditation Explore",86),
 ("headspace","onboarding","onboarding","ios","light","Headspace onboarding","Goal selection onboarding with friendly illustrations",["card","button","progress-bar","illustration"],["illustrated","warm"],["#ff7e1d","#fff8ef"],"What brings you to Headspace? Reduce stress Sleep better Continue",87),
 ("headspace","paywall","paywall","ios","light","Headspace subscription","Subscription paywall with annual and monthly plan cards",["plan-card","toggle","button"],["warm"],["#ff7e1d","#ffffff"],"Annual Monthly Start free trial",82),
 ("supabase","dashboard","dashboard","web","dark","Supabase table editor","Database table editor with sidebar, grid and SQL tab",["sidebar","table","tabs","button"],["dark","dense"],["#1c1c1c","#3ecf8e"],"Table Editor SQL Editor Database Authentication Storage",84),
 ("supabase","pricing","pricing-page","web","dark","Supabase pricing","Pricing with Free, Pro, Team and Enterprise and compute add-ons",["pricing-table","plan-card","table","faq"],["dark"],["#1c1c1c","#3ecf8e"],"Free Pro Team Enterprise per month Compute add-ons",83),
 ("supabase","signin","sign-in","web","dark","Supabase sign in","Sign in with GitHub, SSO and email form",["form","button"],["dark"],["#1c1c1c","#3ecf8e"],"Welcome back Continue with GitHub Sign in",82),
 ("github","repo","detail","web","light","GitHub repository","Repository page with file list, README and sidebar about",["tabs","table","sidebar","button"],["light","dense"],["#ffffff","#1f2328","#1f883d"],"Code Issues Pull requests Actions README",85),
 ("github","settings","settings","web","dark","GitHub settings","Account settings with sidebar sections and form fields",["sidebar","form","toggle","avatar"],["dark","dense"],["#0d1117","#e6edf3"],"Public profile Account Appearance Notifications",80),
 ("github","pricing","pricing-page","web","light","GitHub pricing","Pricing page with Free, Team and Enterprise and a monthly yearly toggle",["pricing-table","plan-card","toggle","faq"],["light"],["#ffffff","#1f2328"],"Free Team Enterprise Pay yearly Pay monthly",81),
 ("perplexity","home","search","web","dark","Perplexity home","Answer engine home with a centered search field and suggestions",["search-field","chat-input","list"],["minimal","dark"],["#191a1a","#20b8cd"],"Where knowledge begins Ask anything Focus Attach",88),
 ("perplexity","answer","chat","web","dark","Perplexity answer","Answer page with sources cards and follow-up input",["card","chat-input","list"],["minimal","dark"],["#191a1a","#20b8cd"],"Sources Answer Related Ask follow-up",87),
 ("claude","chat","chat","web","light","Claude chat","Chat conversation with sidebar history, artifacts and composer",["chat-input","sidebar","message-list"],["minimal","warm"],["#f5f4ed","#d97757","#141413"],"How can I help you today? Reply to Claude",91),
 ("claude","home","home","web","light","Claude new chat","New chat greeting with composer and model picker",["chat-input","dropdown","button"],["minimal","warm"],["#f5f4ed","#d97757"],"Good evening What can I help with? Model",90),
 ("claude","mobile-chat","chat","ios","dark","Claude mobile chat","Mobile chat in dark mode with composer and attachments",["chat-input","message-list","button"],["minimal","dark","warm"],["#262624","#d97757"],"Chat with Claude Message",88),
 ("strava","feed","feed","ios","light","Strava feed","Activity feed with map cards, kudos and comments",["card","map","avatar","tab-bar"],["bold"],["#fc4c02","#ffffff"],"Home Kudos Comment Following",84),
 ("strava","record","detail","ios","dark","Strava record","Recording screen with big stats and a start button",["button","map","stat"],["bold","dark"],["#fc4c02","#000000"],"Time Distance Pace Start",83),
 ("strava","signup","sign-up","ios","light","Strava sign up","Sign up with Apple, Google and email and a hero photo",["button","form","hero"],["bold"],["#fc4c02","#ffffff"],"Join Strava Sign up with Apple Continue with Google",80),
 ("stripe","signin","sign-in","web","light","Stripe sign in","Sign in card with email, password and passkey option",["form","button","card"],["light","gradient"],["#635bff","#ffffff"],"Sign in to your account Email Password Continue",86),
 ("linear","changelog","changelog","web","dark","Linear changelog","Changelog with dated entries and large product images",["list","image","navbar"],["dark","editorial"],["#08090a","#f7f8f8"],"Changelog New Improvements Fixes",85),
 ("vercel","signup","sign-up","web","dark","Vercel sign up","Sign up with GitHub, GitLab, Bitbucket and plan choice",["form","button","radio"],["dark","monochrome"],["#000000","#ffffff"],"Let's create your account Hobby Pro Continue with GitHub",84),
 ("notion","settings","settings","web","light","Notion settings","Settings modal with sidebar and toggles",["modal","sidebar","toggle"],["minimal","light"],["#ffffff","#37352f"],"My account My settings Notifications Connections",83),
 ("mercury","onboarding","onboarding","web","light","Mercury onboarding","Onboarding checklist with progress bar and next steps",["progress-bar","checklist","button"],["minimal","light"],["#5266eb","#ffffff"],"Finish setting up 3 of 5 complete Add funds Invite team",86),
 ("revolut","onboarding","onboarding","ios","dark","Revolut onboarding","Phone number onboarding with progress bar and keypad",["progress-bar","keypad","form"],["dark","bold"],["#191c1f","#0666eb"],"Let's get started Phone number Continue",80),
 ("arc","settings","settings","web","light","Arc settings","Settings with profiles, toggles and shortcut list",["toggle","list","tabs"],["playful"],["#fffcec","#3139fb"],"General Profiles Shortcuts Advanced",79),
 ("raycast","settings","settings","web","dark","Raycast settings","Preferences window with tabs, hotkey recorder and toggles",["tabs","toggle","list"],["dark"],["#070708","#ff6363"],"General Extensions Account Advanced Raycast Hotkey",82),
 ("github","dashboard","dashboard","web","dark","GitHub home","Dashboard feed with repositories sidebar and recent activity",["sidebar","card","search-field"],["dark","dense"],["#0d1117","#e6edf3"],"Home Top repositories Recent activity",79),
 ("headspace","player","player","ios","dark","Headspace player","Meditation player with progress ring and play button",["progress-ring","button","illustration"],["dark","illustrated"],["#181a1f","#ff7e1d"],"Basics Day 1 10 min",84),
 ("duolingo","leaderboard","leaderboard","ios","light","Duolingo leaderboard","Weekly league leaderboard with avatars and ranks",["list","avatar","badge"],["playful","colorful"],["#58cc02","#ffffff"],"Diamond League Top 10 advance to the next league",83),
]

PATTERNS = {  # screen key -> (slug, title, why principle slugs)
 "linear/pricing": ("linear-dark-pricing-yearly-toggle", "Dark pricing with yearly toggle", ["visual-hierarchy", "restraint"]),
 "stripe/checkout": ("stripe-hosted-checkout", "Focused hosted checkout", ["one-primary-action", "forms"]),
 "mercury/dashboard": ("mercury-banking-dashboard", "Calm banking dashboard", ["visual-hierarchy", "data-density"]),
 "things/today": ("things-today-list", "Today list with quiet checkboxes", ["restraint", "spacing"]),
 "duolingo/onboarding": ("duolingo-onboarding-progress", "Onboarding with progress bar", ["goal-gradient", "feedback"]),
 "notion/onboarding": ("notion-use-case-onboarding", "Use case onboarding cards", ["hicks-law", "progressive-disclosure"]),
 "vercel/dashboard": ("vercel-monochrome-projects", "Monochrome projects dashboard", ["restraint", "contrast"]),
 "claude/chat": ("claude-warm-chat", "Warm chat with artifacts", ["typography", "chat-ui"]),
 "headspace/paywall": ("headspace-plan-paywall", "Friendly subscription paywall", ["one-primary-action", "anchoring"]),
 "perplexity/home": ("perplexity-answer-home", "Answer engine home", ["one-primary-action", "restraint"]),
 "mercury/pricing": ("mercury-pricing-annual-switch", "Pricing with annual switch", ["anchoring", "visual-hierarchy"]),
 "supabase/dashboard": ("supabase-table-editor", "Dense table editor", ["data-density", "navigation"]),
}

SYSTEMS = {
 "linear": ("linear-inspired", "Linear-inspired", "Dark, precise, violet accent", {"color": {"light": {"canvas": "#f7f8f8", "ink": "#08090a", "accent": "#5e6ad2"}, "dark": {"canvas": "#08090a", "ink": "#f7f8f8", "accent": "#5e6ad2"}}, "type": {"family": {"body": "Inter", "mono": "Berkeley Mono"}, "scale": [13, 15, 17, 21, 28, 48], "weight": {"regular": 400, "medium": 510}}, "space": {"1": "4px", "2": "8px", "3": "12px", "4": "16px", "6": "24px"}, "radius": {"sm": "4px", "md": "6px", "lg": "12px"}, "shadow": {"float": "0 8px 24px rgba(0,0,0,.4)"}, "motion": {"fast": "120ms", "base": "200ms"}}),
 "stripe": ("stripe-inspired", "Stripe-inspired", "Light, editorial, gradients used sparingly", {"color": {"light": {"canvas": "#ffffff", "ink": "#0a2540", "accent": "#635bff"}, "dark": {"canvas": "#0a2540", "ink": "#ffffff", "accent": "#7a73ff"}}, "type": {"family": {"body": "Sohne", "mono": "Sohne Mono"}, "scale": [14, 16, 18, 24, 32, 48], "weight": {"regular": 400, "semibold": 500}}, "space": {"1": "4px", "2": "8px", "4": "16px", "8": "32px"}, "radius": {"sm": "4px", "md": "8px"}, "shadow": {"card": "0 2px 5px rgba(50,50,93,.1)"}, "motion": {"base": "200ms"}}),
 "things": ("things-inspired", "Things-inspired", "Quiet, airy, blue accent", {"color": {"light": {"canvas": "#ffffff", "ink": "#1c1c1e", "accent": "#1b6ef3"}, "dark": {"canvas": "#1c1c1e", "ink": "#ffffff", "accent": "#3d8bff"}}, "type": {"family": {"body": "SF Pro"}, "scale": [13, 15, 17, 22, 28], "weight": {"regular": 400, "semibold": 600}}, "space": {"1": "4px", "2": "8px", "4": "16px"}, "radius": {"md": "10px"}, "motion": {"base": "250ms"}}),
 "mercury": ("mercury-inspired", "Mercury-inspired", "Calm fintech with indigo accent", {"color": {"light": {"canvas": "#ffffff", "ink": "#171721", "accent": "#5266eb"}, "dark": {"canvas": "#171721", "ink": "#ffffff", "accent": "#7d8cf2"}}, "type": {"family": {"body": "Arcadia"}, "scale": [13, 15, 18, 24, 36], "weight": {"regular": 400, "medium": 480}}, "space": {"1": "4px", "2": "8px", "4": "16px"}, "radius": {"md": "8px"}, "motion": {"base": "180ms"}}),
}

LESSONS = [
 ("foundations", "visual-hierarchy", "Visual hierarchy", "Guide the eye with size, weight and contrast so the most important thing is seen first."),
 ("foundations", "spacing", "Spacing", "Use a 4px grid and consistent gaps so related things group and unrelated things breathe."),
 ("foundations", "typography", "Typography", "About four sizes and two weights carry most interfaces; line height 1.5 to 1.6 for body."),
 ("foundations", "contrast", "Contrast", "Text needs 4.5:1 against its background; contrast also directs attention."),
 ("principles", "hicks-law", "Hick's law", "More choices take longer to decide; group and reduce options."),
 ("principles", "goal-gradient", "Goal-gradient effect", "People speed up as they near a goal; show progress."),
 ("principles", "restraint", "Restraint", "One accent, few sizes, no decoration without purpose."),
 ("interaction", "one-primary-action", "One primary action", "Each screen has one clear next step; everything else is quieter."),
 ("interaction", "forms", "Forms", "Short forms, labels above fields, inline validation and clear errors."),
]

out = ["-- Generated by scripts/gen_seed.py. Do not edit by hand.", "begin;"]
out.append(f"insert into auth.users (id, email) values ({q(uid('user','mira'))}, 'mira@example.com'), ({q(uid('user','sam'))}, 'sam@example.com');")
out.append(f"insert into public.profiles (id, handle, name, role) values ({q(uid('user','mira'))}, 'mira', 'Mira Chen', 'creator'), ({q(uid('user','sam'))}, 'sam', 'Sam Ortiz', 'member') on conflict (id) do update set handle = excluded.handle, name = excluded.name, role = excluded.role;")
for slug, (name, cat, url, plats) in APPS.items():
    out.append(f"insert into public.apps (id, slug, name, url, category, platforms, credit_name, credit_url, description) values ({q(uid('app',slug))}, {q(slug)}, {q(name)}, {q(url)}, {q(cat)}, {arr(plats)}, {q(name)}, {q(url)}, {q(name + ' product UI')});")
for (app, key, st, plat, theme, title, summary, els, styles, colors, ocr, score) in S:
    sid = uid('screen', app, key)
    alt = f"{APPS[app][0]} {summary[0].lower() + summary[1:]}"
    out.append(
        "insert into public.screens (id, app_id, platform, theme, screen_type, title, page_url, image_url, thumb_url, width, height, ocr_text, ui_elements, colors, styles, alt_text, summary, taste_score, source, captured_at) values ("
        f"{q(sid)}, {q(uid('app',app))}, {q(plat)}, {q(theme)}, {q(st)}, {q(title)}, {q(APPS[app][2])}, {q(f'/media/screens/{app}-{key}.webp')}, {q(f'/media/screens/{app}-{key}-thumb.webp')}, "
        f"{1440 if plat=='web' else 390}, {900 if plat=='web' else 844}, {q(ocr)}, {arr(els)}, {arr(colors)}, {arr(styles)}, {q(alt)}, {q(summary)}, {score}, 'fixture', '2026-11-01'::timestamptz + interval '{len(out)} hours');")
# a hidden screen that must never appear
out.append(f"insert into public.screens (id, app_id, screen_type, title, image_url, width, height, summary, status, source) values ({q(uid('screen','hidden'))}, {q(uid('app','linear'))}, 'pricing-page', 'Hidden draft pricing', '/media/x.webp', 10, 10, 'Draft pricing page that is hidden', 'hidden', 'fixture');")
for key, (slug, title, why) in PATTERNS.items():
    app, k = key.split('/')
    row = next(r for r in S if r[0]==app and r[1]==k)
    creator = q(uid('user','mira')) if app in ('things', 'claude') else 'null'
    whyj = [{"point": f"{title}: {p.replace('-', ' ')} done well", "principle": p} for p in why]
    variants = {t: f"[{t}] Build a {row[2].replace('-', ' ')} in the spirit of {APPS[app][0]}: {row[6].lower()}." for t in ("claude-code", "cursor", "lovable", "v0", "bolt")}
    tokens = {"color": {c: c for c in row[9]}}
    out.append(
        "insert into public.patterns (id, slug, screen_id, creator_id, title, summary, tokens, prompt, prompt_variants, why, rubric, rubric_avg, status, featured_at) values ("
        f"{q(uid('pattern',slug))}, {q(slug)}, {q(uid('screen',app,k))}, {creator}, {q(title)}, {q(row[6])}, {js(tokens)}, {q('Build a ' + row[2].replace('-', ' ') + ' like this: ' + row[6].lower() + '. Use one accent, a 4px grid and real copy.')}, {js(variants)}, {js(whyj)}, {js({'hierarchy': 4, 'composition': 4, 'typography': 5, 'color': 4, 'copy': 4, 'craft': 5, 'originality': 4})}, 4.3, 'published', {'now()' if slug.startswith(('linear','things')) else 'null'});")
out.append(f"insert into public.patterns (id, slug, screen_id, title, prompt, status) values ({q(uid('pattern','draft'))}, 'draft-pattern', {q(uid('screen','linear','settings'))}, 'Draft settings pattern', 'x', 'draft');")
for app, (slug, name, desc, tokens) in SYSTEMS.items():
    sid, vid = uid('system', slug), uid('system-version', slug)
    out.append(f"insert into public.systems (id, slug, name, description, app_id, source, visibility, status) values ({q(sid)}, {q(slug)}, {q(name)}, {q(desc)}, {q(uid('app',app))}, 'explorer', 'public', 'published');")
    comps = [{"name": n} for n in ("button", "input", "card", "nav", "modal", "table", "toast", "tabs")]
    rules = ["One accent color for primary actions", "4px spacing grid", "Body text at least 15px"]
    out.append(f"insert into public.system_versions (id, system_id, version, tokens, components, rules, prompt) values ({q(vid)}, {q(sid)}, 1, {js(tokens)}, {js(comps)}, {js(rules)}, {q('Follow the ' + name + ' system: ' + desc.lower() + '.')});")
    out.append(f"update public.systems set current_version_id = {q(vid)} where id = {q(sid)};")
# a private member system (used by get_my_system) and its workspace
psid, pvid = uid('system', 'sam-private'), uid('system-version', 'sam-private')
out.append(f"insert into public.systems (id, slug, name, description, owner_id, source, visibility, status, forked_from) values ({q(psid)}, 'sam-brand', 'Sam brand', 'Private fork', {q(uid('user','sam'))}, 'fork', 'private', 'published', {q(uid('system','linear-inspired'))});")
out.append(f"insert into public.system_versions (id, system_id, version, tokens, prompt) values ({q(pvid)}, {q(psid)}, 1, {js(SYSTEMS['linear'][3])}, 'Follow Sam brand.');")
out.append(f"update public.systems set current_version_id = {q(pvid)} where id = {q(psid)};")
out.append(f"insert into public.workspaces (user_id, active_system_id) values ({q(uid('user','sam'))}, {q(psid)}) on conflict (user_id) do update set active_system_id = excluded.active_system_id;")
for i, (track, slug, title, summary) in enumerate(LESSONS):
    out.append(f"insert into public.lessons (id, track, slug, title, summary, body, position) values ({q(uid('lesson',slug))}, {q(track)}, {q(slug)}, {q(title)}, {q(summary)}, {q(summary + ' Look at real screens in the library and compare.')}, {i});")
flows = [("linear-onboarding", "linear", "Linear onboarding", "onboarding", ["signin", "onboarding"]), ("mercury-sign-up", "mercury", "Mercury sign up", "sign-up", ["signup", "onboarding"]), ("stripe-checkout", "stripe", "Stripe checkout", "checkout", ["pricing", "checkout"]), ("duolingo-onboarding", "duolingo", "Duolingo onboarding", "onboarding", ["onboarding", "lesson", "paywall"])]
for slug, app, name, ft, keys in flows:
    ids = "array[" + ",".join(q(uid('screen', app, k)) + "::uuid" for k in keys) + "]"
    out.append(f"insert into public.flows (id, slug, app_id, name, flow_type, screen_ids) values ({q(uid('flow',slug))}, {q(slug)}, {q(uid('app',app))}, {q(name)}, {q(ft)}, {ids});")
out.append("commit;")
p = pathlib.Path(__file__).resolve().parent.parent / "tests/fixtures/seed.sql"
p.write_text("\n".join(out) + "\n")
print(f"wrote {p} ({len(S)} screens, {len(PATTERNS)} patterns, {len(SYSTEMS)} systems)")
