#!/usr/bin/env python3
"""Generate golden/queries.json: 200 real-style queries with relevance judgments.

A judgment is a set of attribute constraints; a result is relevant when it meets all of them
(any-of within a list). Judging by attributes keeps the set valid as the library grows.
Run: python3 scripts/gen_golden.py
"""
import json, pathlib

Q = []
def add(q, **rel):
    Q.append({"q": q, "relevant": rel})

# Screen types, many phrasings.
types = {
    "pricing-page": ["pricing page", "pricing page examples", "saas pricing", "pricing plans", "plans page", "pricing table design", "pricing with faq", "pricing tiers"],
    "onboarding": ["onboarding", "onboarding flow", "welcome screens", "onboarding screens mobile", "user onboarding examples", "first run experience", "getting started screen"],
    "sign-up": ["sign up page", "signup form", "create account screen", "registration page", "open account flow"],
    "sign-in": ["login page", "sign in screen", "log in with google", "auth page", "login form design"],
    "dashboard": ["dashboard", "admin dashboard", "analytics dashboard", "saas dashboard", "dashboard with sidebar", "dashboard with chart"],
    "settings": ["settings page", "account settings", "preferences window", "settings with toggles", "settings sidebar"],
    "checkout": ["checkout", "checkout page", "payment form", "card checkout"],
    "empty-state": ["empty state", "empty state illustration", "blank state", "no data screen"],
    "landing-page": ["landing page", "saas landing page", "homepage hero", "marketing page"],
    "paywall": ["paywall", "subscription paywall", "upgrade screen", "premium plan screen", "free trial paywall"],
    "chat": ["chat ui", "ai chat interface", "chat conversation screen", "assistant chat"],
    "home": ["home screen", "mobile home screen", "today screen"],
    "docs": ["documentation page", "api docs"],
    "changelog": ["changelog", "release notes page"],
    "search-results": ["search results", "extension store"],
    "lesson": ["lesson screen", "quiz question"],
    "leaderboard": ["leaderboard", "league ranking"],
    "payment": ["send money", "currency exchange screen", "money transfer"],
    "feed": ["activity feed"],
    "player": ["meditation player", "audio player"],
}
for st, phrases in types.items():
    for p in phrases:
        add(p, screen_type=[st])

# Type + theme.
for st, p in [("pricing-page", "pricing"), ("dashboard", "dashboard"), ("settings", "settings"), ("onboarding", "onboarding"), ("sign-in", "login"), ("chat", "chat")]:
    add(f"dark {p}", screen_type=[st], theme=["dark"])
    add(f"{p} dark mode", screen_type=[st], theme=["dark"])
for st, p in [("pricing-page", "pricing page"), ("dashboard", "dashboard"), ("onboarding", "onboarding"), ("checkout", "checkout")]:
    add(f"light {p}", screen_type=[st], theme=["light"])
    add(f"clean light {p}", screen_type=[st], theme=["light"])

# Type + element.
for q, st, el in [
    ("pricing page with yearly toggle", "pricing-page", "toggle"), ("dark pricing page with yearly toggle", "pricing-page", "toggle"),
    ("pricing monthly yearly switch", "pricing-page", "toggle"), ("onboarding with progress bar", "onboarding", "progress-bar"),
    ("onboarding progress indicator", "onboarding", "progress-bar"), ("dashboard with chart", "dashboard", "chart"),
    ("dashboard with table", "dashboard", "table"), ("dashboard sidebar navigation", "dashboard", "sidebar"),
    ("settings with toggle list", "settings", "toggle"), ("settings sidebar sections", "settings", "sidebar"),
    ("paywall with plan cards", "paywall", "plan-card"), ("paywall yearly toggle", "paywall", "toggle"),
    ("sign up stepper", "sign-up", "stepper"), ("chat with composer", "chat", "chat-input"),
    ("onboarding illustration", "onboarding", "illustration"), ("home with tab bar", "home", "tab-bar"),
    ("empty state with button", "empty-state", "button"), ("pricing faq", "pricing-page", "faq"),
    ("checkout card form", "checkout", "form"), ("search page with search field", "search", "search-field"),
]:
    add(q, screen_type=[st], ui_elements=[el])

# Elements alone.
for q, el in [
    ("yearly toggle", "toggle"), ("progress bar", "progress-bar"), ("plan cards", "plan-card"), ("sidebar navigation", "sidebar"),
    ("bottom tab bar", "tab-bar"), ("command palette", "command-palette"), ("keypad", "keypad"), ("checkbox list", "checkbox"),
    ("data table", "table"), ("chart", "chart"), ("chat composer", "chat-input"), ("stepper", "stepper"),
    ("modal settings", "modal"), ("code sample tabs", "code-block"), ("segmented control", "segmented-control"),
    ("progress ring", "progress-ring"), ("map card", "map"), ("search bar", "search-field"), ("avatars", "avatar"), ("mascot illustration", "illustration"),
]:
    add(q, ui_elements=[el])

# App-specific.
apps = {"linear": "Linear", "stripe": "Stripe", "mercury": "Mercury", "notion": "Notion", "vercel": "Vercel", "raycast": "Raycast",
        "things": "Things", "arc": "Arc", "revolut": "Revolut", "duolingo": "Duolingo", "headspace": "Headspace", "supabase": "Supabase",
        "github": "GitHub", "perplexity": "Perplexity", "claude": "Claude", "strava": "Strava"}
for slug, name in apps.items():
    add(f"{name} UI", app=[slug])
    add(f"{name.lower()} design", app=[slug])
for q, slug, st in [
    ("Linear pricing", "linear", "pricing-page"), ("Stripe checkout", "stripe", "checkout"), ("Mercury dashboard", "mercury", "dashboard"),
    ("Notion onboarding", "notion", "onboarding"), ("Vercel dashboard", "vercel", "dashboard"), ("Duolingo paywall", "duolingo", "paywall"),
    ("Headspace onboarding", "headspace", "onboarding"), ("Supabase pricing", "supabase", "pricing-page"), ("GitHub settings", "github", "settings"),
    ("Claude chat", "claude", "chat"), ("Revolut home", "revolut", "home"), ("Raycast settings", "raycast", "settings"),
    ("Linear settings", "linear", "settings"), ("Stripe dashboard", "stripe", "dashboard"), ("Strava sign up", "strava", "sign-up"),
]:
    add(q, app=[slug], screen_type=[st])

# "Like X" and categories.
for q, rel in [
    ("fintech dashboard like Mercury", {"screen_type": ["dashboard"], "category": ["fintech"]}),
    ("banking app home", {"category": ["fintech"]}), ("fintech pricing", {"category": ["fintech"], "screen_type": ["pricing-page"]}),
    ("developer tools pricing", {"category": ["developer-tools"], "screen_type": ["pricing-page"]}),
    ("productivity app onboarding", {"category": ["productivity"], "screen_type": ["onboarding"]}),
    ("education app lesson", {"category": ["education"]}), ("meditation app", {"category": ["health"]}),
    ("fitness app feed", {"category": ["health"]}), ("ai chat app", {"category": ["ai"]}),
    ("dashboard like Linear", {"screen_type": ["dashboard"]}), ("pricing like Stripe", {"screen_type": ["pricing-page"]}),
    ("onboarding like Duolingo", {"screen_type": ["onboarding"]}),
]:
    add(q, **rel)

# Platform.
for q, rel in [
    ("ios onboarding", {"platform": ["ios"], "screen_type": ["onboarding"]}), ("iphone paywall", {"platform": ["ios"], "screen_type": ["paywall"]}),
    ("mobile login", {"platform": ["ios", "android"], "screen_type": ["sign-in", "sign-up"]}), ("mobile home screen", {"platform": ["ios", "android"], "screen_type": ["home"]}),
    ("web dashboard", {"platform": ["web"], "screen_type": ["dashboard"]}), ("web pricing page", {"platform": ["web"], "screen_type": ["pricing-page"]}),
    ("ios app settings", {"platform": ["ios", "web"], "screen_type": ["settings"]}), ("mobile chat", {"platform": ["ios", "android"], "screen_type": ["chat"]}),
]:
    add(q, **rel)

# Styles.
for q, rel in [
    ("minimal dashboard", {"styles": ["minimal"], "screen_type": ["dashboard"]}), ("playful onboarding", {"styles": ["playful"], "screen_type": ["onboarding"]}),
    ("monochrome ui", {"styles": ["monochrome"]}), ("dense data table", {"styles": ["dense"]}), ("illustrated empty state", {"screen_type": ["empty-state"]}),
    ("colorful app", {"styles": ["colorful"]}), ("warm minimal chat", {"screen_type": ["chat"]}), ("glowing dark landing page", {"screen_type": ["landing-page"]}),
    ("editorial landing page", {"screen_type": ["landing-page"]}), ("bold fitness app", {"styles": ["bold"]}),
]:
    add(q, **rel)

# Text on screen (OCR) and descriptive phrases.
for q, rel in [
    ("billed yearly save 20%", {"ui_elements": ["toggle"]}), ("continue with google", {"screen_type": ["sign-in", "sign-up"]}),
    ("how can I help you today", {"app": ["claude"]}), ("start free trial", {"screen_type": ["paywall"]}), ("step 2 of 5", {"ui_elements": ["progress-bar", "stepper"]}),
    ("day streak", {"app": ["duolingo"]}), ("gross volume", {"app": ["stripe"]}), ("money in money out", {"app": ["mercury"]}),
    ("import git repository", {"app": ["vercel"]}), ("translate this sentence", {"screen_type": ["lesson"]}),
    ("plan comparison table", {"screen_type": ["pricing-page"]}), ("contact sales enterprise", {"screen_type": ["pricing-page"]}),
    ("pick a template", {"screen_type": ["empty-state"]}), ("kudos", {"app": ["strava"]}), ("sources answer", {"app": ["perplexity"]}),
    ("issue tracker", {"app": ["linear"]}), ("table editor", {"app": ["supabase"]}), ("to-do list", {"ui_elements": ["checkbox"]}),
    ("currency exchange", {"screen_type": ["payment"]}), ("pull requests", {"app": ["github"]}),
]:
    add(q, **rel)

# Partial words typed in the search box.
for q, rel in [("pric", {"screen_type": ["pricing-page"]}), ("onboa", {"screen_type": ["onboarding"]}), ("dashb", {"screen_type": ["dashboard"]}),
               ("setti", {"screen_type": ["settings"]}), ("checko", {"screen_type": ["checkout"]}), ("paywa", {"screen_type": ["paywall"]})]:
    add(q, **rel)

assert len(Q) >= 200, len(Q)
Q = Q[:200] if len(Q) > 200 else Q
p = pathlib.Path(__file__).resolve().parent.parent / "golden/queries.json"
p.write_text(json.dumps({"version": 1, "k": 10, "thresholds": {"precision_at_10": 0.6, "zero_result_rate": 0.05}, "queries": Q}, indent=1) + "\n")
print(f"wrote {len(Q)} queries to {p}")
