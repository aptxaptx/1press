//! Design system exports (CLAUDE.md section 14). Every export carries a credit line linking back.
//!
//! Tokens are free-form JSON; the conventional groups are `color.light`, `color.dark`,
//! `type.family`, `type.scale`, `type.weight`, `space`, `radius`, `shadow`, `motion`.
//! Unknown groups are still exported by flattening.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};

#[derive(
    Debug,
    Clone,
    Copy,
    PartialEq,
    Eq,
    Serialize,
    Deserialize,
    schemars::JsonSchema,
    utoipa::ToSchema,
    Default,
)]
#[serde(rename_all = "kebab-case")]
pub enum Format {
    /// CSS custom properties.
    #[default]
    Css,
    /// W3C design tokens JSON.
    Json,
    /// Tailwind config (theme.extend).
    Tailwind,
    /// shadcn/ui theme variables.
    Shadcn,
    /// React Native theme object (TypeScript).
    ReactNative,
    /// Figma Tokens Studio JSON.
    Figma,
    /// CLAUDE.md section for Claude Code.
    ClaudeMd,
    /// .cursorrules for Cursor.
    Cursorrules,
}

impl Format {
    pub const ALL: [Format; 8] = [
        Format::Css,
        Format::Json,
        Format::Tailwind,
        Format::Shadcn,
        Format::ReactNative,
        Format::Figma,
        Format::ClaudeMd,
        Format::Cursorrules,
    ];

    pub fn as_str(&self) -> &'static str {
        match self {
            Format::Css => "css",
            Format::Json => "json",
            Format::Tailwind => "tailwind",
            Format::Shadcn => "shadcn",
            Format::ReactNative => "react-native",
            Format::Figma => "figma",
            Format::ClaudeMd => "claude-md",
            Format::Cursorrules => "cursorrules",
        }
    }

    pub fn parse(s: &str) -> Option<Self> {
        Self::ALL
            .into_iter()
            .find(|f| f.as_str() == s.trim().to_ascii_lowercase())
    }

    pub fn filename(&self) -> &'static str {
        match self {
            Format::Css => "tokens.css",
            Format::Json => "tokens.json",
            Format::Tailwind => "tailwind.config.js",
            Format::Shadcn => "globals.css",
            Format::ReactNative => "theme.ts",
            Format::Figma => "figma-tokens.json",
            Format::ClaudeMd => "CLAUDE.md",
            Format::Cursorrules => ".cursorrules",
        }
    }
}

pub struct SystemInput<'a> {
    pub name: &'a str,
    pub version: i32,
    pub url: &'a str,
    pub tokens: &'a Value,
    pub rules: &'a Value,
    pub prompt: &'a str,
    pub credit_text: &'a str,
}

pub fn export(f: Format, s: &SystemInput) -> String {
    match f {
        Format::Css => css(s),
        Format::Json => serde_json::to_string_pretty(&w3c(s)).unwrap_or_default() + "\n",
        Format::Tailwind => tailwind(s),
        Format::Shadcn => shadcn(s),
        Format::ReactNative => react_native(s),
        Format::Figma => serde_json::to_string_pretty(&figma(s)).unwrap_or_default() + "\n",
        Format::ClaudeMd => claude_md(s),
        Format::Cursorrules => cursorrules(s),
    }
}

fn credit_line(s: &SystemInput) -> String {
    format!(
        "{} v{} from 1press: {} ({})",
        s.name, s.version, s.url, s.credit_text
    )
}

/// Lowercase kebab-case for a token key.
fn key(k: &str) -> String {
    let mut out = String::new();
    for (i, ch) in k.chars().enumerate() {
        if ch.is_ascii_uppercase() {
            if i > 0 {
                out.push('-');
            }
            out.push(ch.to_ascii_lowercase());
        } else if ch.is_ascii_alphanumeric() {
            out.push(ch);
        } else {
            out.push('-');
        }
    }
    out.trim_matches('-').to_string()
}

fn scalar(v: &Value) -> Option<String> {
    match v {
        Value::String(s) => Some(s.clone()),
        Value::Number(n) => Some(n.to_string()),
        Value::Bool(b) => Some(b.to_string()),
        _ => None,
    }
}

/// Flatten nested JSON into (path, value) pairs. Arrays are indexed from 1.
fn flatten(prefix: &str, v: &Value, out: &mut Vec<(String, String)>) {
    match v {
        Value::Object(m) => {
            for (k, child) in m {
                let p = if prefix.is_empty() {
                    key(k)
                } else {
                    format!("{prefix}-{}", key(k))
                };
                flatten(&p, child, out);
            }
        }
        Value::Array(a) => {
            for (i, child) in a.iter().enumerate() {
                flatten(&format!("{prefix}-{}", i + 1), child, out);
            }
        }
        other => {
            if let Some(s) = scalar(other) {
                out.push((prefix.to_string(), s));
            }
        }
    }
}

fn group<'a>(t: &'a Value, path: &[&str]) -> Option<&'a Map<String, Value>> {
    let mut cur = t;
    for p in path {
        cur = cur.get(*p)?;
    }
    cur.as_object()
}

fn px(v: &str) -> String {
    if v.chars().all(|c| c.is_ascii_digit() || c == '.') {
        format!("{v}px")
    } else {
        v.to_string()
    }
}

fn num(v: &str) -> Value {
    let t = v.trim_end_matches("px").trim_end_matches("ms");
    t.parse::<f64>()
        .map(|n| json!(n))
        .unwrap_or_else(|_| json!(v))
}

fn css(s: &SystemInput) -> String {
    let t = s.tokens;
    let mut out = format!("/* {} */\n:root {{\n", credit_line(s));
    let mut rest = t.clone();
    if let Some(c) = group(t, &["color", "light"]) {
        for (k, v) in c {
            if let Some(v) = scalar(v) {
                out.push_str(&format!("  --color-{}: {};\n", key(k), v));
            }
        }
    }
    if let Some(obj) = rest.as_object_mut() {
        if let Some(Value::Object(color)) = obj.get_mut("color") {
            color.remove("light");
            color.remove("dark");
        }
        if let Some(Value::Object(ty)) = obj.get_mut("type")
            && let Some(Value::Array(scale)) = ty.remove("scale")
        {
            for (i, v) in scale.iter().enumerate() {
                if let Some(v) = scalar(v) {
                    out.push_str(&format!("  --type-scale-{}: {};\n", i + 1, px(&v)));
                }
            }
        }
    }
    let mut flat = Vec::new();
    flatten("", &rest, &mut flat);
    for (k, v) in flat {
        let v = if k.starts_with("space") || k.starts_with("radius") {
            px(&v)
        } else {
            v
        };
        out.push_str(&format!("  --{k}: {v};\n"));
    }
    out.push_str("}\n");
    if let Some(c) = group(t, &["color", "dark"]) {
        let mut dark = String::new();
        for (k, v) in c {
            if let Some(v) = scalar(v) {
                dark.push_str(&format!("    --color-{}: {};\n", key(k), v));
            }
        }
        out.push_str(&format!(
            "\n@media (prefers-color-scheme: dark) {{\n  :root:not([data-theme='light']) {{\n{dark}  }}\n}}\n\n[data-theme='dark'] {{\n{}}}\n",
            dark.replace("    --", "  --")
        ));
    }
    out
}

fn w3c_type(path: &str, v: &str) -> &'static str {
    if v.starts_with('#') || v.starts_with("rgb") || v.starts_with("oklch") || v.starts_with("hsl")
    {
        "color"
    } else if path.contains("family") {
        "fontFamily"
    } else if path.contains("weight") {
        "fontWeight"
    } else if v.ends_with("ms") || path.starts_with("motion") {
        "duration"
    } else if path.starts_with("shadow") {
        "shadow"
    } else if v.ends_with("px")
        || v.ends_with("rem")
        || path.starts_with("space")
        || path.starts_with("radius")
        || path.contains("scale")
    {
        "dimension"
    } else {
        "string"
    }
}

fn w3c_node(path: &str, v: &Value) -> Value {
    match v {
        Value::Object(m) => {
            let mut o = Map::new();
            for (k, c) in m {
                o.insert(k.clone(), w3c_node(&format!("{path}.{k}"), c));
            }
            Value::Object(o)
        }
        Value::Array(a) => {
            let mut o = Map::new();
            for (i, c) in a.iter().enumerate() {
                o.insert(
                    (i + 1).to_string(),
                    w3c_node(&format!("{path}.{}", i + 1), c),
                );
            }
            Value::Object(o)
        }
        other => {
            let s = scalar(other).unwrap_or_default();
            let p = path.trim_start_matches('.');
            let ty = w3c_type(p, &s);
            let value = if ty == "dimension" {
                json!(px(&s))
            } else if ty == "fontWeight" {
                num(&s)
            } else {
                json!(s)
            };
            json!({ "$value": value, "$type": ty })
        }
    }
}

fn w3c(s: &SystemInput) -> Value {
    let mut root = match w3c_node("", s.tokens) {
        Value::Object(m) => m,
        _ => Map::new(),
    };
    root.insert("$description".into(), json!(credit_line(s)));
    Value::Object(root)
}

fn figma(s: &SystemInput) -> Value {
    fn conv(path: &str, v: &Value) -> Value {
        match v {
            Value::Object(m) => Value::Object(
                m.iter()
                    .map(|(k, c)| (k.clone(), conv(&format!("{path}.{k}"), c)))
                    .collect(),
            ),
            Value::Array(a) => Value::Object(
                a.iter()
                    .enumerate()
                    .map(|(i, c)| ((i + 1).to_string(), conv(&format!("{path}.{}", i + 1), c)))
                    .collect(),
            ),
            other => {
                let s = scalar(other).unwrap_or_default();
                let p = path.trim_start_matches('.');
                let ty = match w3c_type(p, &s) {
                    "color" => "color",
                    "fontFamily" => "fontFamilies",
                    "fontWeight" => "fontWeights",
                    "dimension" if p.starts_with("radius") => "borderRadius",
                    "dimension" if p.starts_with("space") => "spacing",
                    "dimension" => "fontSizes",
                    "shadow" => "boxShadow",
                    _ => "other",
                };
                json!({ "value": if ty == "fontSizes" || ty == "spacing" || ty == "borderRadius" { px(&s) } else { s }, "type": ty })
            }
        }
    }
    json!({ "global": conv("", s.tokens), "$metadata": { "credit": credit_line(s), "tokenSetOrder": ["global"] } })
}

fn obj_of(m: Option<&Map<String, Value>>, f: impl Fn(&str) -> Value) -> Value {
    Value::Object(
        m.map(|m| {
            m.iter()
                .filter_map(|(k, v)| scalar(v).map(|s| (key(k), f(&s))))
                .collect()
        })
        .unwrap_or_default(),
    )
}

fn tailwind(s: &SystemInput) -> String {
    let t = s.tokens;
    let font_family = obj_of(group(t, &["type", "family"]), |v| {
        json!([v, "system-ui", "sans-serif"])
    });
    let font_size: Value = t
        .pointer("/type/scale")
        .and_then(|v| v.as_array())
        .map(|a| {
            let names = ["xs", "sm", "base", "lg", "xl", "2xl", "3xl", "4xl", "5xl"];
            Value::Object(
                a.iter()
                    .enumerate()
                    .filter_map(|(i, v)| {
                        scalar(v).map(|s| {
                            (
                                names
                                    .get(i)
                                    .map(|n| n.to_string())
                                    .unwrap_or(format!("{}", i + 1)),
                                json!(px(&s)),
                            )
                        })
                    })
                    .collect(),
            )
        })
        .unwrap_or(json!({}));
    let theme = json!({
        "colors": obj_of(group(t, &["color", "light"]), |v| json!(v)),
        "fontFamily": font_family,
        "fontSize": font_size,
        "fontWeight": obj_of(group(t, &["type", "weight"]), |v| json!(v)),
        "spacing": obj_of(group(t, &["space"]), |v| json!(px(v))),
        "borderRadius": obj_of(group(t, &["radius"]), |v| json!(px(v))),
        "boxShadow": obj_of(group(t, &["shadow"]), |v| json!(v)),
        "transitionDuration": obj_of(group(t, &["motion"]), |v| json!(v)),
    });
    format!(
        "// {}\n/** @type {{import('tailwindcss').Config}} */\nmodule.exports = {{\n  theme: {{\n    extend: {}\n  }}\n}};\n",
        credit_line(s),
        serde_json::to_string_pretty(&theme)
            .unwrap_or_default()
            .replace('\n', "\n    ")
    )
}

/// Map our semantic color names to shadcn variable names.
fn shadcn_vars(c: &Map<String, Value>) -> Vec<(String, String)> {
    let pick = |names: &[&str]| names.iter().find_map(|n| c.get(*n).and_then(scalar));
    let mut v = Vec::new();
    let pairs: [(&str, &[&str]); 12] = [
        ("background", &["canvas", "background", "bg"]),
        ("foreground", &["ink", "text", "foreground"]),
        ("card", &["surface", "card", "canvas"]),
        ("card-foreground", &["ink", "text"]),
        ("popover", &["surface", "canvas"]),
        ("popover-foreground", &["ink", "text"]),
        ("primary", &["accent", "primary", "brand"]),
        ("primary-foreground", &["on-accent", "canvas", "surface"]),
        ("muted", &["accent-soft", "muted-bg", "surface"]),
        ("muted-foreground", &["muted", "muted-text"]),
        ("border", &["line", "border"]),
        ("ring", &["accent", "primary"]),
    ];
    for (name, keys) in pairs {
        if let Some(val) = pick(keys) {
            v.push((name.to_string(), val));
        }
    }
    if let Some(val) = pick(&["line", "border"]) {
        v.push(("input".into(), val));
    }
    if let Some(val) = pick(&["danger", "destructive", "error"]) {
        v.push(("destructive".into(), val));
    }
    v
}

fn shadcn(s: &SystemInput) -> String {
    let t = s.tokens;
    let radius = group(t, &["radius"])
        .and_then(|r| r.get("md").or_else(|| r.values().next()))
        .and_then(scalar)
        .map(|r| px(&r))
        .unwrap_or_else(|| "0.5rem".into());
    let mut out = format!("/* {} */\n@layer base {{\n  :root {{\n", credit_line(s));
    if let Some(c) = group(t, &["color", "light"]) {
        for (k, v) in shadcn_vars(c) {
            out.push_str(&format!("    --{k}: {v};\n"));
        }
    }
    out.push_str(&format!("    --radius: {radius};\n  }}\n"));
    if let Some(c) = group(t, &["color", "dark"]) {
        out.push_str("  .dark {\n");
        for (k, v) in shadcn_vars(c) {
            out.push_str(&format!("    --{k}: {v};\n"));
        }
        out.push_str("  }\n");
    }
    out.push_str("}\n");
    out
}

fn rn_value(v: &Value) -> Value {
    match v {
        Value::Object(m) => {
            Value::Object(m.iter().map(|(k, c)| (k.clone(), rn_value(c))).collect())
        }
        Value::Array(a) => Value::Array(a.iter().map(rn_value).collect()),
        Value::String(s) if s.ends_with("px") => num(s),
        other => other.clone(),
    }
}

fn react_native(s: &SystemInput) -> String {
    format!(
        "// {}\nexport const theme = {} as const;\n\nexport type Theme = typeof theme;\n",
        credit_line(s),
        serde_json::to_string_pretty(&rn_value(s.tokens)).unwrap_or_default()
    )
}

fn rules_list(s: &SystemInput) -> Vec<String> {
    s.rules
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|r| {
                    r.as_str()
                        .map(String::from)
                        .or_else(|| r.get("rule").and_then(|x| x.as_str()).map(String::from))
                })
                .collect()
        })
        .unwrap_or_default()
}

fn token_lines(s: &SystemInput) -> Vec<String> {
    let mut flat = Vec::new();
    flatten("", s.tokens, &mut flat);
    flat.into_iter()
        .map(|(k, v)| format!("- `{k}`: {v}"))
        .collect()
}

fn claude_md(s: &SystemInput) -> String {
    let mut out = format!(
        "## Design system: {} (v{})\n\nFrom 1press: {}\n{}\n\nFollow this system for every screen you build or change.\n\n",
        s.name, s.version, s.url, s.credit_text
    );
    if !s.prompt.trim().is_empty() {
        out.push_str(&format!("### Direction\n\n{}\n\n", s.prompt.trim()));
    }
    let rules = rules_list(s);
    if !rules.is_empty() {
        out.push_str("### Rules\n\n");
        for r in rules {
            out.push_str(&format!("- {r}\n"));
        }
        out.push('\n');
    }
    out.push_str("### Tokens\n\nUse these values through CSS variables or the theme; never hard-code other colors or sizes.\n\n");
    for l in token_lines(s) {
        out.push_str(&l);
        out.push('\n');
    }
    out.push_str("\nTo refresh: ask your assistant to call the 1press MCP tool get_system, or run `npx 1press pull`.\n");
    out
}

fn cursorrules(s: &SystemInput) -> String {
    let mut out = format!(
        "# {}\n# Design system {} v{}. Follow it for all UI work.\n\n",
        credit_line(s),
        s.name,
        s.version
    );
    if !s.prompt.trim().is_empty() {
        out.push_str(&format!("{}\n\n", s.prompt.trim()));
    }
    for r in rules_list(s) {
        out.push_str(&format!("- {r}\n"));
    }
    out.push_str("\nTokens:\n");
    for l in token_lines(s) {
        out.push_str(&l);
        out.push('\n');
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tokens() -> Value {
        json!({
            "color": {"light": {"canvas": "#ffffff", "ink": "#111111", "accent": "#5b45e0", "line": "#e3e1f0"},
                      "dark": {"canvas": "#14132a", "ink": "#eeedf9", "accent": "#8f7dff"}},
            "type": {"family": {"body": "Inter"}, "scale": [14, 16, 20], "weight": {"regular": 400}},
            "space": {"1": "4px", "2": 8},
            "radius": {"md": "10px"},
            "shadow": {"float": "0 8px 24px rgba(0,0,0,.2)"},
            "motion": {"base": "200ms"}
        })
    }

    fn input<'a>(t: &'a Value, rules: &'a Value) -> SystemInput<'a> {
        SystemInput {
            name: "Test",
            version: 3,
            url: "https://1press.com/s/test",
            tokens: t,
            rules,
            prompt: "Be calm.",
            credit_text: "Design by Test",
        }
    }

    #[test]
    fn every_format_carries_credit() {
        let t = tokens();
        let r = json!(["One accent"]);
        for f in Format::ALL {
            let out = export(f, &input(&t, &r));
            assert!(
                out.contains("https://1press.com/s/test"),
                "{f:?} lacks credit link"
            );
            assert!(!out.is_empty());
        }
    }

    #[test]
    fn css_has_light_dark_and_scale() {
        let t = tokens();
        let out = export(Format::Css, &input(&t, &json!([])));
        assert!(out.contains("--color-accent: #5b45e0;"));
        assert!(out.contains("[data-theme='dark']"));
        assert!(out.contains("--color-accent: #8f7dff;"));
        assert!(out.contains("--type-scale-2: 16px;"));
        assert!(out.contains("--space-2: 8px;"));
        assert!(out.contains("--radius-md: 10px;"));
        assert!(out.contains("--type-family-body: Inter;"));
    }

    #[test]
    fn w3c_json_types() {
        let t = tokens();
        let v: Value = serde_json::from_str(&export(Format::Json, &input(&t, &json!([])))).unwrap();
        assert_eq!(v["color"]["light"]["accent"]["$type"], "color");
        assert_eq!(v["space"]["2"]["$value"], "8px");
        assert_eq!(v["type"]["weight"]["regular"]["$type"], "fontWeight");
        assert_eq!(v["motion"]["base"]["$type"], "duration");
    }

    #[test]
    fn shadcn_maps_semantic_names() {
        let t = tokens();
        let out = export(Format::Shadcn, &input(&t, &json!([])));
        assert!(out.contains("--primary: #5b45e0;"));
        assert!(out.contains("--background: #ffffff;"));
        assert!(out.contains("--border: #e3e1f0;"));
        assert!(out.contains(".dark {"));
        assert!(out.contains("--radius: 10px;"));
    }

    #[test]
    fn tailwind_and_rn_and_md() {
        let t = tokens();
        let r = json!(["One accent", {"rule": "4px grid"}]);
        let tw = export(Format::Tailwind, &input(&t, &r));
        assert!(tw.contains("\"accent\": \"#5b45e0\""));
        assert!(tw.contains("\"base\": \"20px\""));
        let rn = export(Format::ReactNative, &input(&t, &r));
        assert!(rn.contains("\"1\": 4"));
        let md = export(Format::ClaudeMd, &input(&t, &r));
        assert!(md.contains("- One accent") && md.contains("- 4px grid"));
        assert!(md.contains("Be calm."));
        let cr = export(Format::Cursorrules, &input(&t, &r));
        assert!(cr.contains("color-light-accent"));
    }

    #[test]
    fn format_parse_roundtrip() {
        for f in Format::ALL {
            assert_eq!(Format::parse(f.as_str()), Some(f));
        }
        assert_eq!(Format::parse("CLAUDE-MD"), Some(Format::ClaudeMd));
        assert_eq!(Format::parse("svg"), None);
    }
}
