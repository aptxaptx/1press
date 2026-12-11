//! Public response types shared by the MCP tools and the REST API.
//! Every item carries credit and a link back to 1press (CLAUDE.md section 22).

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema, JsonSchema, PartialEq)]
pub struct Credit {
    /// Who made it: the app or the creator.
    pub name: String,
    /// The maker's own site or 1press profile.
    pub url: String,
    /// Ready-to-paste credit line.
    pub text: String,
    /// The item's page on 1press.
    pub source: String,
}

impl Credit {
    pub fn new(name: &str, url: &str, source: &str, creator_handle: Option<&str>) -> Self {
        let text = match creator_handle {
            Some(h) => format!("Pattern by @{h}, from {name}. Found on 1press: {source}"),
            None => format!("Design by {name}. Found on 1press: {source}"),
        };
        Self {
            name: name.into(),
            url: url.into(),
            text,
            source: source.into(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema, JsonSchema, PartialEq)]
pub struct AppRef {
    pub slug: String,
    pub name: String,
    /// The app's page on 1press.
    pub url: String,
    pub category: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema, JsonSchema, PartialEq)]
pub struct PatternRef {
    pub slug: String,
    pub title: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema, JsonSchema)]
pub struct ScreenHit {
    pub id: Uuid,
    pub title: Option<String>,
    pub app: AppRef,
    pub screen_type: Option<String>,
    pub platform: String,
    pub theme: String,
    pub summary: Option<String>,
    pub ui_elements: Vec<String>,
    pub styles: Vec<String>,
    pub colors: Vec<String>,
    pub thumbnail_url: String,
    pub image_url: String,
    pub taste_score: Option<i32>,
    /// "auto-captured" for Explorer screens.
    pub label: Option<String>,
    pub pattern: Option<PatternRef>,
    pub url: String,
    pub credit: Credit,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub score: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema, JsonSchema)]
pub struct WhyPoint {
    pub point: String,
    /// Lesson slug that explains the principle.
    pub principle: Option<String>,
    pub lesson_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema, JsonSchema)]
pub struct PatternHit {
    pub id: Uuid,
    pub slug: String,
    pub title: String,
    pub summary: Option<String>,
    /// Short "why it works" summary built from the why points.
    pub why_summary: String,
    pub app: AppRef,
    pub screen_type: Option<String>,
    pub platform: String,
    pub thumbnail_url: String,
    pub rubric_avg: Option<f32>,
    pub featured: bool,
    pub url: String,
    pub credit: Credit,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub score: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema, JsonSchema)]
pub struct PatternDetail {
    pub id: Uuid,
    pub slug: String,
    pub title: String,
    pub summary: Option<String>,
    pub app: AppRef,
    pub screen_type: Option<String>,
    pub platform: String,
    pub image_url: String,
    pub thumbnail_url: String,
    /// Design tokens as JSON (colors, type, spacing, radius).
    pub tokens: serde_json::Value,
    /// The Copy prompt.
    pub prompt: String,
    /// Prompt variants keyed by tool: claude-code, cursor, lovable, v0, bolt, replit.
    pub prompt_variants: serde_json::Value,
    pub why: Vec<WhyPoint>,
    pub rubric: serde_json::Value,
    pub rubric_avg: Option<f32>,
    pub pulls: i64,
    pub url: String,
    pub credit: Credit,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema, JsonSchema)]
pub struct SystemHit {
    pub id: Uuid,
    pub slug: String,
    pub name: String,
    pub description: Option<String>,
    pub source: String,
    pub app: Option<AppRef>,
    pub version: Option<i32>,
    pub url: String,
    pub credit: Credit,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema, JsonSchema)]
pub struct SystemExport {
    pub id: Uuid,
    pub slug: String,
    pub name: String,
    pub version: i32,
    pub version_id: Uuid,
    /// Export format: css, json, tailwind, shadcn, react-native, figma, claude-md, cursorrules.
    pub format: String,
    /// Suggested file name for the export.
    pub filename: String,
    /// The export, ready to write to disk.
    pub content: String,
    pub prompt: String,
    pub rules: serde_json::Value,
    pub url: String,
    pub credit: Credit,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema, JsonSchema)]
pub struct Principle {
    pub slug: String,
    pub track: String,
    pub title: String,
    pub summary: String,
    pub body: String,
    pub url: String,
    pub examples: Vec<PatternRef>,
    pub credit: Credit,
}

/// Absolute URL for a stored path ("/media/x.webp") or pass through when already absolute.
pub fn abs_url(site: &str, path: &str) -> String {
    if path.starts_with("http://") || path.starts_with("https://") {
        path.to_string()
    } else if path.starts_with('/') {
        format!("{site}{path}")
    } else {
        format!("{site}/{path}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn abs_url_joins() {
        assert_eq!(
            abs_url("https://1press.com", "/media/a.webp"),
            "https://1press.com/media/a.webp"
        );
        assert_eq!(
            abs_url("https://1press.com", "https://cdn.x/a"),
            "https://cdn.x/a"
        );
        assert_eq!(abs_url("https://1press.com", "a"), "https://1press.com/a");
    }

    #[test]
    fn credit_text_names_creator_when_present() {
        let c = Credit::new(
            "Linear",
            "https://linear.app",
            "https://1press.com/p/x",
            Some("mira"),
        );
        assert!(c.text.contains("@mira"));
        assert!(c.text.contains("https://1press.com/p/x"));
        let c = Credit::new(
            "Linear",
            "https://linear.app",
            "https://1press.com/p/x",
            None,
        );
        assert!(c.text.starts_with("Design by Linear"));
    }
}
