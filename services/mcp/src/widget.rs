//! Inline cards for ChatGPT and other MCP Apps hosts (P7-05).
//!
//! One HTML resource (`ui://1press/cards-v1.html`, MCP Apps `text/html;profile=mcp-app`) renders
//! search results as a strip of screen cards and a pattern as a detail card, each with Copy prompt
//! and a link back. Tools point at it with `_meta.ui.resourceUri` (the standard key ChatGPT
//! prefers) plus the `openai/outputTemplate` alias and status strings. Sources checked
//! 2026-12-11: developers.openai.com/apps-sdk/reference and ext-apps specification 2026-01-26.
//! Bump the URI when the HTML changes in a breaking way: hosts cache by URI.

use rmcp::model::{
    ListResourcesResult, MetaObject, ReadResourceResult, Resource, ResourceContents,
};
use serde_json::{Value, json};

pub const URI: &str = "ui://1press/cards-v1.html";
pub const MIME: &str = "text/html;profile=mcp-app";
const HTML: &str = include_str!("widget/cards.html");

fn obj(v: Value) -> MetaObject {
    match v {
        Value::Object(m) => MetaObject(m),
        _ => MetaObject(Default::default()),
    }
}

/// `_meta` for tools that render cards.
pub fn tool_meta() -> MetaObject {
    obj(json!({
        "ui": { "resourceUri": URI, "visibility": ["model", "app"] },
        "openai/outputTemplate": URI,
        "openai/widgetAccessible": true,
        "openai/toolInvocation/invoking": "Searching 1press",
        "openai/toolInvocation/invoked": "Found on 1press",
    }))
}

fn origin(site: &str) -> String {
    url::Url::parse(site)
        .ok()
        .map(|u| u.origin().ascii_serialization())
        .unwrap_or_else(|| site.to_string())
}

/// Resource `_meta`: images load from the site; no other network access.
fn resource_meta(site: &str) -> MetaObject {
    let o = origin(site);
    obj(json!({
        "ui": {
            "prefersBorder": false,
            "csp": { "connectDomains": [], "resourceDomains": [o] },
            "domain": o,
            "permissions": { "clipboardWrite": {} },
        },
        "openai/widgetDescription": "1press cards: real app screens and patterns with Copy prompt and credit.",
        "openai/widgetPrefersBorder": false,
        "openai/widgetCSP": { "connect_domains": [], "resource_domains": [o], "redirect_domains": [o] },
        "openai/widgetDomain": o,
    }))
}

pub fn list(site: &str) -> ListResourcesResult {
    let mut r = Resource::new(URI, "1press cards");
    r.title = Some("1press cards".into());
    r.description = Some("Inline cards for screens and patterns, with Copy prompt.".into());
    r.mime_type = Some(MIME.into());
    r.meta = Some(resource_meta(site));
    ListResourcesResult {
        resources: vec![r],
        ..Default::default()
    }
}

pub fn read(uri: &str, site: &str) -> Option<ReadResourceResult> {
    (uri == URI).then(|| {
        ReadResourceResult::new(vec![ResourceContents::TextResourceContents {
            uri: URI.into(),
            mime_type: Some(MIME.into()),
            text: HTML.into(),
            meta: Some(resource_meta(site)),
        }])
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn widget_is_self_contained_and_credited() {
        assert!(HTML.starts_with("<!doctype html>"));
        assert!(!HTML.contains("<script src"), "no external scripts");
        assert!(
            !HTML.contains("http://") && !HTML.contains("https://"),
            "no hard-coded hosts"
        );
        assert!(HTML.contains("Copy prompt"));
        assert!(HTML.contains("credit"));
        assert!(HTML.contains("ui/notifications/tool-result"));
        let r = read(URI, "https://1press.com").unwrap();
        let v = serde_json::to_value(&r).unwrap();
        assert_eq!(v["contents"][0]["mimeType"], MIME);
        assert_eq!(
            v["contents"][0]["_meta"]["ui"]["csp"]["resourceDomains"][0],
            "https://1press.com"
        );
        assert!(read("ui://other", "https://1press.com").is_none());
    }
}
