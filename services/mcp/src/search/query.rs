//! Query understanding: plain design language to search terms and facet boosts.
//!
//! Facets found in the text ("dark", "pricing page", "toggle", "like Mercury") become a boost list
//! in rank fusion, never hard filters, so a loose phrase still returns results.

use std::collections::BTreeSet;

use serde::Serialize;

/// Words that never carry meaning in a UI search.
const STOP: &[&str] = &[
    "a",
    "an",
    "the",
    "with",
    "and",
    "or",
    "for",
    "of",
    "in",
    "on",
    "to",
    "like",
    "that",
    "this",
    "my",
    "our",
    "your",
    "some",
    "show",
    "me",
    "find",
    "examples",
    "example",
    "ui",
    "ux",
    "design",
    "screen",
    "screens",
    "inspiration",
    "app",
    "apps",
    "good",
    "great",
    "best",
    "nice",
    "using",
    "has",
    "have",
    "by",
    "from",
    "is",
    "are",
    "page",
];

/// Phrase aliases for screen types. The first phrase matching wins per type.
pub const SCREEN_TYPE_ALIASES: &[(&str, &[&str])] = &[
    (
        "pricing-page",
        &["pricing page", "pricing", "plans page", "plans", "price"],
    ),
    (
        "onboarding",
        &[
            "onboarding",
            "welcome",
            "first run",
            "getting started",
            "setup flow",
        ],
    ),
    (
        "sign-up",
        &[
            "sign up",
            "signup",
            "register",
            "registration",
            "create account",
            "open account",
        ],
    ),
    (
        "sign-in",
        &["sign in", "signin", "log in", "login", "auth page"],
    ),
    (
        "dashboard",
        &["dashboard", "admin", "analytics", "overview"],
    ),
    ("settings", &["settings", "preferences", "account settings"]),
    ("checkout", &["checkout", "payment form", "pay page"]),
    (
        "payment",
        &["send money", "transfer", "exchange", "payment"],
    ),
    (
        "empty-state",
        &["empty state", "empty", "no data", "blank state"],
    ),
    (
        "landing-page",
        &[
            "landing page",
            "landing",
            "homepage",
            "marketing page",
            "hero",
        ],
    ),
    (
        "paywall",
        &["paywall", "upgrade", "subscription", "premium", "trial"],
    ),
    ("chat", &["chat", "conversation", "messages", "assistant"]),
    ("search", &["search page", "search home", "answer engine"]),
    ("search-results", &["search results", "results", "store"]),
    ("docs", &["docs", "documentation", "api reference"]),
    ("changelog", &["changelog", "release notes", "what's new"]),
    ("home", &["home screen", "home", "today", "start page"]),
    ("feed", &["feed", "timeline", "activity feed"]),
    ("lesson", &["lesson", "quiz", "exercise"]),
    ("leaderboard", &["leaderboard", "ranking", "league"]),
    ("player", &["player", "audio player", "media player"]),
    (
        "detail",
        &["detail page", "detail", "project page", "repository"],
    ),
    (
        "success",
        &["success", "celebration", "streak", "confirmation"],
    ),
    ("profile", &["profile", "user page"]),
];

/// Phrase aliases for UI elements.
pub const ELEMENT_ALIASES: &[(&str, &[&str])] = &[
    (
        "toggle",
        &[
            "toggle",
            "switch",
            "yearly toggle",
            "annual toggle",
            "billing toggle",
            "monthly yearly",
        ],
    ),
    (
        "progress-bar",
        &["progress bar", "progress", "progress indicator"],
    ),
    ("stepper", &["stepper", "steps", "step indicator", "wizard"]),
    (
        "pricing-table",
        &["pricing table", "plan comparison", "comparison table"],
    ),
    ("plan-card", &["plan card", "plan cards", "tiers"]),
    ("sidebar", &["sidebar", "side nav", "left nav"]),
    ("tab-bar", &["tab bar", "bottom tabs", "bottom nav"]),
    ("tabs", &["tabs", "tab"]),
    ("table", &["table", "data table", "grid view"]),
    ("chart", &["chart", "graph", "cash flow"]),
    (
        "search-field",
        &["search field", "search bar", "search box"],
    ),
    ("command-palette", &["command palette", "cmd k", "launcher"]),
    ("modal", &["modal", "dialog", "popup"]),
    ("toast", &["toast", "snackbar", "notification"]),
    ("form", &["form", "fields", "input"]),
    ("checkbox", &["checkbox", "checkboxes", "to-do", "todo"]),
    (
        "chat-input",
        &["composer", "chat input", "prompt box", "message box"],
    ),
    ("keypad", &["keypad", "number pad"]),
    ("avatar", &["avatar", "avatars"]),
    ("illustration", &["illustration", "illustrated", "mascot"]),
    ("faq", &["faq", "questions"]),
    ("card", &["card", "cards"]),
    ("map", &["map"]),
    ("code-block", &["code sample", "code block", "code"]),
    ("segmented-control", &["segmented control", "segmented"]),
    ("checklist", &["checklist"]),
    ("progress-ring", &["progress ring", "ring"]),
];

pub const STYLE_ALIASES: &[(&str, &[&str])] = &[
    ("minimal", &["minimal", "minimalist", "clean", "simple"]),
    ("playful", &["playful", "fun", "friendly"]),
    ("colorful", &["colorful", "colourful", "vibrant", "bright"]),
    (
        "monochrome",
        &["monochrome", "black and white", "grayscale"],
    ),
    ("dense", &["dense", "compact", "data heavy"]),
    ("illustrated", &["illustrated"]),
    ("editorial", &["editorial", "serif"]),
    ("gradient", &["gradient", "gradients"]),
    ("glow", &["glow", "glowing", "neon"]),
    ("warm", &["warm", "cozy"]),
    ("bold", &["bold", "loud"]),
];

pub const CATEGORY_ALIASES: &[(&str, &[&str])] = &[
    (
        "fintech",
        &["fintech", "banking", "bank", "finance", "payments"],
    ),
    (
        "productivity",
        &["productivity", "task manager", "todo app", "notes"],
    ),
    (
        "developer-tools",
        &["developer tools", "devtools", "developer", "dev tool"],
    ),
    ("education", &["education", "learning", "edtech"]),
    ("health", &["health", "fitness", "meditation", "wellness"]),
    ("ai", &["ai", "llm", "chatbot"]),
    ("browser", &["browser"]),
];

pub const PLATFORM_ALIASES: &[(&str, &[&str])] = &[
    ("ios", &["ios", "iphone", "ipad", "mobile app", "mobile"]),
    ("android", &["android"]),
    ("web", &["web", "website", "desktop", "saas"]),
];

#[derive(Debug, Clone, Default, Serialize, PartialEq)]
pub struct Parsed {
    /// Lowercased, normalized text.
    pub text: String,
    /// Meaningful words for full-text search (stop words removed).
    pub terms: Vec<String>,
    pub screen_types: Vec<String>,
    pub elements: Vec<String>,
    pub styles: Vec<String>,
    pub categories: Vec<String>,
    pub platforms: Vec<String>,
    pub theme: Option<String>,
    /// App slugs named in the query ("like Mercury", "stripe checkout").
    pub apps: Vec<String>,
}

impl Parsed {
    pub fn has_facets(&self) -> bool {
        !(self.screen_types.is_empty()
            && self.elements.is_empty()
            && self.styles.is_empty()
            && self.categories.is_empty()
            && self.platforms.is_empty()
            && self.theme.is_none()
            && self.apps.is_empty())
    }
}

/// Normalize: lowercase, keep letters, digits, '#', '-', '\'' and spaces; collapse whitespace.
pub fn normalize(q: &str) -> String {
    let mut s = String::with_capacity(q.len());
    for ch in q.chars().flat_map(char::to_lowercase) {
        if ch.is_alphanumeric() || ch == '#' || ch == '\'' {
            s.push(ch);
        } else {
            s.push(' ');
        }
    }
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn contains_phrase(hay: &str, phrase: &str) -> bool {
    let padded = format!(" {hay} ");
    padded.contains(&format!(" {phrase} "))
}

fn match_aliases(text: &str, table: &[(&str, &[&str])]) -> Vec<String> {
    let mut out = Vec::new();
    for (slug, phrases) in table {
        if phrases.iter().any(|p| contains_phrase(text, &normalize(p))) {
            out.push((*slug).to_string());
        }
    }
    out
}

/// Parse a query. `apps` is the list of (slug, lowercase name) known to the library.
pub fn parse(q: &str, apps: &[(String, String)]) -> Parsed {
    let text = normalize(q);
    let mut p = Parsed {
        text: text.clone(),
        ..Default::default()
    };
    p.screen_types = match_aliases(&text, SCREEN_TYPE_ALIASES);
    // "search results" also contains "search": keep the more specific type only.
    if p.screen_types.iter().any(|s| s == "search-results") {
        p.screen_types.retain(|s| s != "search");
    }
    if p.screen_types
        .iter()
        .any(|s| s == "landing-page" || s == "pricing-page")
    {
        p.screen_types.retain(|s| s != "home");
    }
    p.elements = match_aliases(&text, ELEMENT_ALIASES);
    if p.elements.iter().any(|e| e == "tab-bar") {
        p.elements.retain(|e| e != "tabs");
    }
    p.styles = match_aliases(&text, STYLE_ALIASES);
    p.categories = match_aliases(&text, CATEGORY_ALIASES);
    p.platforms = match_aliases(&text, PLATFORM_ALIASES);
    if p.platforms.iter().any(|x| x == "ios") && contains_phrase(&text, "mobile") {
        p.platforms.push("android".into());
    }
    p.theme = if contains_phrase(&text, "dark") || contains_phrase(&text, "dark mode") {
        Some("dark".into())
    } else if contains_phrase(&text, "light") || contains_phrase(&text, "light mode") {
        Some("light".into())
    } else {
        None
    };
    for (slug, name) in apps {
        let name = normalize(name);
        if !name.is_empty() && (contains_phrase(&text, &name) || contains_phrase(&text, slug)) {
            p.apps.push(slug.clone());
        }
    }
    let mut seen = BTreeSet::new();
    p.terms = text
        .split(' ')
        .filter(|w| !w.is_empty() && !STOP.contains(w) && !w.starts_with('#'))
        .map(|w| w.trim_matches('\'').to_string())
        .filter(|w| !w.is_empty() && seen.insert(w.clone()))
        .take(12)
        .collect();
    p
}

/// Build an OR tsquery string from terms. The last term gets a prefix match for search-as-you-type.
/// Terms are already alphanumeric (normalize), so no tsquery syntax can leak in.
pub fn tsquery(terms: &[String], prefix_last: bool) -> Option<String> {
    let clean: Vec<String> = terms
        .iter()
        .map(|t| {
            t.chars()
                .filter(|c| c.is_alphanumeric())
                .collect::<String>()
        })
        .filter(|t| !t.is_empty())
        .collect();
    if clean.is_empty() {
        return None;
    }
    let n = clean.len();
    Some(
        clean
            .iter()
            .enumerate()
            .map(|(i, t)| {
                if prefix_last && i == n - 1 && t.len() >= 2 {
                    format!("{t}:*")
                } else {
                    t.clone()
                }
            })
            .collect::<Vec<_>>()
            .join(" | "),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn apps() -> Vec<(String, String)> {
        vec![
            ("mercury".into(), "mercury".into()),
            ("linear".into(), "linear".into()),
        ]
    }

    #[test]
    fn dark_pricing_with_yearly_toggle() {
        let p = parse("dark pricing page with yearly toggle", &apps());
        assert_eq!(p.theme.as_deref(), Some("dark"));
        assert_eq!(p.screen_types, vec!["pricing-page"]);
        assert!(p.elements.contains(&"toggle".to_string()));
        assert_eq!(p.terms, vec!["dark", "pricing", "yearly", "toggle"]);
    }

    #[test]
    fn app_names_and_categories() {
        let p = parse("fintech dashboard like Mercury", &apps());
        assert_eq!(p.apps, vec!["mercury"]);
        assert_eq!(p.categories, vec!["fintech"]);
        assert_eq!(p.screen_types, vec!["dashboard"]);
    }

    #[test]
    fn onboarding_progress() {
        let p = parse("onboarding with progress bar", &[]);
        assert_eq!(p.screen_types, vec!["onboarding"]);
        assert_eq!(p.elements, vec!["progress-bar"]);
    }

    #[test]
    fn login_synonym_and_mobile() {
        let p = parse("mobile login", &[]);
        assert_eq!(p.screen_types, vec!["sign-in"]);
        assert_eq!(p.platforms, vec!["ios", "android"]);
    }

    #[test]
    fn normalize_strips_syntax() {
        assert_eq!(normalize("  Hello!!  (world) & <x> "), "hello world x");
        assert_eq!(
            tsquery(&["a".into(), "b'c".into()], true).unwrap(),
            "a | bc:*"
        );
    }

    #[test]
    fn tsquery_handles_empty_and_prefix() {
        assert!(tsquery(&[], true).is_none());
        assert_eq!(
            tsquery(&["pricing".into(), "tog".into()], true).unwrap(),
            "pricing | tog:*"
        );
        assert_eq!(tsquery(&["pricing".into()], false).unwrap(), "pricing");
    }

    #[test]
    fn no_facets_for_plain_words() {
        let p = parse("zebra", &[]);
        assert!(!p.has_facets());
        assert_eq!(p.terms, vec!["zebra"]);
    }
}
