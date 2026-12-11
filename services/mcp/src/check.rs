//! check_taste (P2-10, CLAUDE.md section 13): score pasted code against the taste standard.
//!
//! The real checker lives in TypeScript (packages/tools/src/check, tools lane). The service calls
//! it through the web app's internal route `/api/mcp/check`. Without INTERNAL_API_URL (local
//! development, tests) a small built-in rule set stands in, and the result says so.
//! Pasted code is never stored.

use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::{
    error::{AppError, AppResult},
    state::AppState,
};

pub const MAX_CODE: usize = 200_000;

#[derive(Debug, Clone, Serialize, Deserialize, schemars::JsonSchema, utoipa::ToSchema)]
pub struct CheckResult {
    /// 0 to 100 on the 1press taste standard.
    pub score: i64,
    /// Marks by severity, each with a fix and a /learn link.
    pub marks: Vec<Value>,
    /// A prompt that fixes the marks.
    pub prompt: String,
    /// Honest, funny roast of the same findings (when asked for).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub roast: Option<Value>,
    /// full (the site's checker) or basic (built-in fallback rules).
    pub engine: String,
    pub learn_url: String,
    pub credit: String,
}

pub async fn check(
    st: &AppState,
    code: &str,
    filename: Option<&str>,
    roast: bool,
) -> AppResult<CheckResult> {
    if code.trim().is_empty() {
        return Err(AppError::BadRequest(
            "Paste some UI code (HTML, CSS, JSX, TSX or Tailwind) to check.".into(),
        ));
    }
    if code.len() > MAX_CODE {
        return Err(AppError::BadRequest(format!(
            "That is more than {} KB; check one screen or component at a time.",
            MAX_CODE / 1000
        )));
    }
    let site = &st.config.site_url;
    let mut r = match &st.config.internal_url {
        Some(base) => remote(st, base, code, filename, roast).await?,
        None => basic(code),
    };
    r.learn_url = format!("{site}/standard");
    r.credit = format!(
        "Checked against the 1press taste standard: {site}/standard. Full checker with roast mode: {site}/check"
    );
    Ok(r)
}

async fn remote(
    st: &AppState,
    base: &str,
    code: &str,
    filename: Option<&str>,
    roast: bool,
) -> AppResult<CheckResult> {
    let mut req = st
        .http
        .post(format!("{base}/api/mcp/check"))
        .timeout(std::time::Duration::from_secs(15))
        .json(&json!({ "code": code, "filename": filename, "roast": roast }));
    if let Some(t) = &st.config.internal_token {
        req = req.bearer_auth(t);
    }
    let res = req
        .send()
        .await
        .map_err(|e| AppError::Upstream(format!("taste checker unreachable ({e})")))?;
    if !res.status().is_success() {
        return Err(AppError::Upstream(format!(
            "taste checker answered {}",
            res.status()
        )));
    }
    let mut r: CheckResult = res
        .json()
        .await
        .map_err(|e| AppError::Upstream(format!("taste checker reply: {e}")))?;
    r.engine = "full".into();
    Ok(r)
}

fn mark(rule: &str, severity: &str, title: &str, detail: String, fix: &str, learn: &str) -> Value {
    json!({ "rule": rule, "severity": severity, "title": title, "detail": detail, "fix": fix, "learn": learn })
}

/// Built-in fallback: a handful of the baseline rules read straight from the source text.
pub fn basic(code: &str) -> CheckResult {
    let lower = code.to_ascii_lowercase();
    let mut marks = Vec::new();

    let sizes: BTreeSet<String> = scan_values(&lower, "font-size:")
        .into_iter()
        .chain(tailwind(
            &lower,
            &[
                "text-xs",
                "text-sm",
                "text-base",
                "text-lg",
                "text-xl",
                "text-2xl",
                "text-3xl",
                "text-4xl",
                "text-5xl",
                "text-6xl",
                "text-7xl",
            ],
        ))
        .collect();
    if sizes.len() > 6 {
        marks.push(mark(
            "type-scale",
            "medium",
            "Too many type sizes",
            format!("{} font sizes; about 4 is enough.", sizes.len()),
            "Pick a scale of about 4 sizes and map every text style onto it.",
            "foundations/typography",
        ));
    }
    let weights: BTreeSet<String> = scan_values(&lower, "font-weight:")
        .into_iter()
        .chain(tailwind(
            &lower,
            &[
                "font-thin",
                "font-light",
                "font-normal",
                "font-medium",
                "font-semibold",
                "font-bold",
                "font-extrabold",
                "font-black",
            ],
        ))
        .collect();
    if weights.len() > 3 {
        marks.push(mark(
            "weights",
            "low",
            "Too many font weights",
            format!("{} weights; 2 carry hierarchy best.", weights.len()),
            "Use a regular and one heavier weight.",
            "foundations/typography",
        ));
    }
    let colors: BTreeSet<String> = hex_colors(&lower)
        .into_iter()
        .filter(|c| !is_neutral(c))
        .collect();
    if colors.len() > 3 {
        marks.push(mark(
            "color-count",
            "medium",
            "Too many accent colors",
            format!(
                "{} saturated colors: {}.",
                colors.len(),
                colors
                    .iter()
                    .take(6)
                    .cloned()
                    .collect::<Vec<_>>()
                    .join(", ")
            ),
            "Keep one accent for primary actions and links; use neutrals for the rest.",
            "foundations/color",
        ));
    }
    if lower.contains("linear-gradient") || lower.contains("bg-gradient-to") {
        marks.push(mark(
            "gradients",
            "low",
            "Decorative gradient",
            "Gradients used as decoration.".into(),
            "Use flat surfaces; let content carry the page.",
            "foundations/color",
        ));
    }
    if code.chars().any(is_emoji) {
        marks.push(mark(
            "emoji-icons",
            "medium",
            "Emoji used as icons",
            "Emoji in the UI read as placeholder icons.".into(),
            "Use one icon set (Lucide, Phosphor or Heroicons) at one size and stroke.",
            "foundations/iconography",
        ));
    }
    const HYPE: [&str; 8] = [
        "revolutionary",
        "game-changing",
        "game changer",
        "supercharge",
        "unleash",
        "next-level",
        "blazing",
        "seamless",
    ];
    let hype: Vec<&str> = HYPE.iter().copied().filter(|w| lower.contains(w)).collect();
    if !hype.is_empty() {
        marks.push(mark(
            "hype-copy",
            "low",
            "Hype copy",
            format!("Words like {}.", hype.join(", ")),
            "Say what the product does in plain words.",
            "foundations/copy",
        ));
    }
    let off_grid: Vec<String> = scan_values(&lower, "padding:")
        .into_iter()
        .chain(scan_values(&lower, "margin:"))
        .chain(scan_values(&lower, "gap:"))
        .filter(|v| {
            v.trim_end_matches("px")
                .parse::<u32>()
                .is_ok_and(|n| n % 4 != 0)
        })
        .collect();
    if !off_grid.is_empty() {
        marks.push(mark(
            "spacing-grid",
            "low",
            "Spacing off the 4px grid",
            format!(
                "Values like {}.",
                off_grid
                    .iter()
                    .take(4)
                    .cloned()
                    .collect::<Vec<_>>()
                    .join(", ")
            ),
            "Use multiples of 4px for every gap, margin and padding.",
            "foundations/spacing",
        ));
    }
    if (lower.contains("outline: none")
        || lower.contains("outline:none")
        || lower.contains("outline-none"))
        && !lower.contains("focus-visible")
    {
        marks.push(mark(
            "focus",
            "high",
            "Focus is hidden",
            "Outlines removed with no visible focus style.".into(),
            "Add a visible :focus-visible ring in the accent color.",
            "interaction/states",
        ));
    }
    let lost: i64 = marks
        .iter()
        .map(|m| match m["severity"].as_str() {
            Some("high") => 12,
            Some("medium") => 6,
            _ => 2,
        })
        .sum();
    let score = (100 - lost).clamp(5, 100);
    let order = |m: &Value| match m["severity"].as_str() {
        Some("high") => 0,
        Some("medium") => 1,
        _ => 2,
    };
    marks.sort_by_key(order);
    let mut prompt = format!(
        "Improve the design of this UI. It scored {score}/100 on the 1press taste standard.\n\n"
    );
    if marks.is_empty() {
        prompt.push_str(
            "No problems were found by the basic rules. Keep the structure and tighten details.\n",
        );
    } else {
        prompt.push_str("Fix these, in this order:\n");
        for (i, m) in marks.iter().enumerate() {
            prompt.push_str(&format!(
                "{}. {} ({}): {}\n",
                i + 1,
                m["title"].as_str().unwrap_or(""),
                m["severity"].as_str().unwrap_or(""),
                m["fix"].as_str().unwrap_or("")
            ));
        }
    }
    prompt.push_str("\nKeep to the baseline: one primary action per screen; about 4 type sizes, 2 weights, 1 accent color, a 4px spacing grid; real copy, no decorative gradients or emoji icons; 4.5:1 text contrast, 44px targets, visible focus.");
    CheckResult {
        score,
        marks,
        prompt,
        roast: None,
        engine: "basic".into(),
        learn_url: String::new(),
        credit: String::new(),
    }
}

fn scan_values(s: &str, prop: &str) -> Vec<String> {
    s.match_indices(prop)
        .filter_map(|(i, _)| {
            let rest = &s[i + prop.len()..];
            let end = rest.find([';', '}', '"', '\'', '\n']).unwrap_or(rest.len());
            let v = rest[..end].trim();
            (!v.is_empty() && v.len() < 40)
                .then(|| v.split_whitespace().next().unwrap_or(v).to_string())
        })
        .collect()
}

fn tailwind(s: &str, classes: &[&str]) -> Vec<String> {
    classes
        .iter()
        .filter(|c| {
            s.match_indices(*c).any(|(i, _)| {
                let before = s[..i].chars().last();
                let after = s[i + c.len()..].chars().next();
                before.is_none_or(|b| {
                    b.is_whitespace() || b == '"' || b == '\'' || b == ':' || b == '`'
                }) && after.is_none_or(|a| a.is_whitespace() || a == '"' || a == '\'' || a == '`')
            })
        })
        .map(|c| c.to_string())
        .collect()
}

fn hex_colors(s: &str) -> Vec<String> {
    let b = s.as_bytes();
    let mut out = Vec::new();
    for (i, _) in s.match_indices('#') {
        let hex: String = s[i + 1..]
            .chars()
            .take_while(|c| c.is_ascii_hexdigit())
            .collect();
        let prev_ok = i == 0 || !b[i - 1].is_ascii_alphanumeric();
        if prev_ok && (hex.len() == 6 || hex.len() == 3) {
            let full = if hex.len() == 3 {
                hex.chars().flat_map(|c| [c, c]).collect()
            } else {
                hex
            };
            out.push(format!("#{full}"));
        }
    }
    out
}

/// Grays and near-grays are neutrals, not accents.
fn is_neutral(c: &str) -> bool {
    let v: Vec<u8> = (0..3)
        .filter_map(|i| u8::from_str_radix(&c[1 + i * 2..3 + i * 2], 16).ok())
        .collect();
    if v.len() != 3 {
        return true;
    }
    let (max, min) = (*v.iter().max().unwrap_or(&0), *v.iter().min().unwrap_or(&0));
    max - min < 24
}

fn is_emoji(c: char) -> bool {
    matches!(c as u32, 0x1F300..=0x1FAFF | 0x2600..=0x27BF | 0x1F000..=0x1F2FF)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clean_code_scores_high() {
        let r = basic(
            ".btn { font-size: 16px; padding: 8px 16px; color: #5b45e0; background: #ffffff; }\n.btn:focus-visible { outline: 2px solid #5b45e0; }",
        );
        assert_eq!(r.score, 100, "{:?}", r.marks);
        assert!(r.marks.is_empty());
    }

    #[test]
    fn generic_ai_look_gets_marks() {
        let code = r#"<div class="bg-gradient-to-r from-purple-500 to-pink-500 text-5xl font-extrabold">🚀 Supercharge your workflow</div>
<style>.a{font-size:11px;color:#ff0000}.b{font-size:13px;color:#00ff00}.c{font-size:15px;color:#0000ff}.d{font-size:17px;color:#ff00ff}
.e{font-size:19px;padding:7px}.f{font-size:23px;outline:none}.g{font-size:29px}</style>"#;
        let r = basic(code);
        let rules: Vec<&str> = r
            .marks
            .iter()
            .map(|m| m["rule"].as_str().unwrap())
            .collect();
        for want in [
            "type-scale",
            "color-count",
            "gradients",
            "emoji-icons",
            "hype-copy",
            "spacing-grid",
            "focus",
        ] {
            assert!(rules.contains(&want), "missing {want}: {rules:?}");
        }
        assert_eq!(rules[0], "focus", "high severity first");
        assert!(r.score < 70);
        assert!(r.prompt.contains("Fix these, in this order"));
    }

    #[test]
    fn neutral_colors_are_not_accents() {
        assert!(is_neutral("#f3f2fa"));
        assert!(is_neutral("#777777"));
        assert!(!is_neutral("#5b45e0"));
    }
}
