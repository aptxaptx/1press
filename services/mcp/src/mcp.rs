//! MCP server over streamable HTTP at /mcp (CLAUDE.md section 22), built on the official rmcp SDK.
//! Every tool is read-only unless stated; every result carries credit and a link back; every
//! item handed out is logged as a pull with source "mcp".

use std::sync::Arc;

use axum::http::request::Parts;
use rmcp::{
    ErrorData, ServerHandler,
    handler::server::{router::tool::ToolRouter, wrapper::Parameters},
    model::{CallToolResult, ContentBlock, Implementation, ServerCapabilities, ServerConfig},
    service::{RequestContext, RoleServer},
    tool, tool_handler, tool_router,
    transport::streamable_http_server::{
        StreamableHttpServerConfig, StreamableHttpService, session::local::LocalSessionManager,
    },
};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use crate::{
    auth, check,
    error::AppError,
    export::Format,
    models::{PatternHit, ScreenHit},
    press,
    repo::{self, Caller},
    search::{self, Filters, SearchRequest},
    state::AppState,
    widget,
};

pub const INSTRUCTIONS: &str = "1press is a free library of great real-world UI. Use it when building or restyling an interface: \
search_patterns for curated, explained examples; search_screens for the wider library; get_pattern for tokens, why it works and a ready prompt; \
search_systems and get_system for a whole design system in CSS, Tailwind, shadcn, W3C JSON, React Native, Figma, CLAUDE.md or .cursorrules; \
get_my_system for the signed-in member's own system; get_principle to explain a design principle; check_taste to score UI code and get a fix prompt; \
press to score a live page and reprint it in a chosen taste (it publishes a result and uses a free daily press, so confirm with the user first). \
Follow the taste standard: one primary action per screen, about 4 type sizes and 2 weights, \
one accent color, a 4px spacing grid, real copy, 4.5:1 contrast, 44px targets. Always keep the credit line from results when you use them.";

#[derive(Debug, Deserialize, JsonSchema)]
pub struct SearchArgs {
    /// What you are looking for in plain words, e.g. "dark pricing page with yearly toggle".
    #[serde(default)]
    pub query: String,
    /// Optional exact filters.
    #[serde(default)]
    pub filters: Option<Filters>,
    /// Number of results, 1 to 20 (default 8).
    #[serde(default)]
    pub limit: Option<u32>,
}

#[derive(Debug, Deserialize, JsonSchema)]
pub struct GetPatternArgs {
    /// Pattern id or slug from search_patterns.
    pub id: String,
    /// Optional tool for a tuned prompt: claude-code, cursor, lovable, v0, bolt or replit.
    #[serde(default)]
    pub tool: Option<String>,
}

#[derive(Debug, Deserialize, JsonSchema)]
pub struct SearchSystemsArgs {
    /// E.g. "dark minimal", "fintech", "Linear". Empty lists featured systems.
    #[serde(default)]
    pub query: String,
    /// Number of results, 1 to 20 (default 8).
    #[serde(default)]
    pub limit: Option<u32>,
}

#[derive(Debug, Deserialize, JsonSchema)]
pub struct GetSystemArgs {
    /// System id or slug from search_systems.
    pub id: String,
    /// Export format: css (default), json, tailwind, shadcn, react-native, figma, claude-md or cursorrules.
    #[serde(default)]
    pub format: Option<Format>,
}

#[derive(Debug, Deserialize, JsonSchema)]
pub struct GetPrincipleArgs {
    /// Principle or lesson slug, e.g. visual-hierarchy, hicks-law, one-primary-action.
    pub slug: String,
}

#[derive(Debug, Deserialize, JsonSchema)]
pub struct GetMySystemArgs {
    /// Export format: css (default), json, tailwind, shadcn, react-native, figma, claude-md or cursorrules.
    #[serde(default)]
    pub format: Option<Format>,
}

#[derive(Debug, Deserialize, JsonSchema)]
pub struct PressArgs {
    /// Public link to the page to press, e.g. https://example.com/pricing.
    pub url: String,
    /// Taste to reprint in: linear, stripe, things, arc, surprise (default), or a design system slug from search_systems.
    #[serde(default)]
    pub taste: Option<String>,
    /// Set to true only after the user agreed to the press described by the first call.
    #[serde(default)]
    pub confirm: bool,
}

#[derive(Debug, Deserialize, JsonSchema)]
pub struct GetPressArgs {
    /// Press id returned by press.
    pub id: String,
}

#[derive(Debug, Deserialize, JsonSchema)]
pub struct CheckTasteArgs {
    /// UI code to check: HTML, CSS, JSX, TSX or Tailwind classes. Not stored.
    pub code: String,
    /// Optional file name, helps detect the language (e.g. Pricing.tsx).
    #[serde(default)]
    pub filename: Option<String>,
    /// Also return roast mode: the same findings as an honest, funny roast.
    #[serde(default)]
    pub roast: bool,
}

#[derive(Clone)]
pub struct OnePressMcp {
    state: AppState,
    tool_router: ToolRouter<Self>,
}

fn tool_error(e: AppError) -> Result<CallToolResult, ErrorData> {
    match e {
        AppError::NotFound => Ok(CallToolResult::error(vec![ContentBlock::text(
            "Not found on 1press. Search first (search_patterns, search_screens or search_systems) and pass an id or slug from the results.",
        )])),
        AppError::BadRequest(m) => Ok(CallToolResult::error(vec![ContentBlock::text(m)])),
        AppError::Unauthorized => Ok(CallToolResult::error(vec![ContentBlock::text(
            "This tool needs a signed-in 1press account. Connect with OAuth or add an API key (https://1press.com/me/keys).",
        )])),
        AppError::RateLimited { retry_after_secs } => {
            Ok(CallToolResult::error(vec![ContentBlock::text(format!(
                "Rate limited. Try again in {retry_after_secs} seconds, or add a free API key for higher limits."
            ))]))
        }
        AppError::Upstream(m) => Ok(CallToolResult::error(vec![ContentBlock::text(format!(
            "1press could not finish this: {m}"
        ))])),
        other => {
            tracing::error!(error = %other, "mcp tool failed");
            Err(ErrorData::internal_error(
                "1press had an internal error",
                None,
            ))
        }
    }
}

fn ok_result<T: Serialize>(text: String, data: &T) -> Result<CallToolResult, ErrorData> {
    let mut r = CallToolResult::success(vec![ContentBlock::text(text)]);
    r.structured_content = Some(
        serde_json::to_value(data).map_err(|e| ErrorData::internal_error(e.to_string(), None))?,
    );
    Ok(r)
}

fn screen_line(i: usize, h: &ScreenHit) -> String {
    format!(
        "{}. {} — {} {} ({}, {}){}\n   {}\n   image: {}\n   {}",
        i + 1,
        h.title.as_deref().unwrap_or("Screen"),
        h.app.name,
        h.screen_type.as_deref().unwrap_or("screen"),
        h.platform,
        h.theme,
        h.pattern
            .as_ref()
            .map(|p| format!(" · pattern: {}", p.slug))
            .unwrap_or_default(),
        h.summary.as_deref().unwrap_or(""),
        h.thumbnail_url,
        h.credit.text
    )
}

fn pattern_line(i: usize, p: &PatternHit) -> String {
    format!(
        "{}. {} [{}] — {} {}\n   Why: {}\n   {}",
        i + 1,
        p.title,
        p.slug,
        p.app.name,
        p.screen_type.as_deref().unwrap_or(""),
        p.why_summary,
        p.credit.text
    )
}

impl OnePressMcp {
    pub fn new(state: AppState) -> Self {
        Self {
            state,
            tool_router: Self::tool_router() + Self::press_router(),
        }
    }

    async fn caller(&self, ctx: &RequestContext<RoleServer>) -> Result<Caller, AppError> {
        let hint = ctx.client_info().map(|i| i.name);
        let Some(parts) = ctx.extensions.get::<Parts>() else {
            return Ok(Caller {
                client: hint.as_deref().and_then(crate::pulls::client_id),
                ..Default::default()
            });
        };
        let peer = parts
            .extensions
            .get::<axum::extract::ConnectInfo<std::net::SocketAddr>>()
            .map(|c| c.0.ip());
        let caller = auth::resolve(&self.state, &parts.headers, peer, hint.as_deref()).await?;
        crate::ratelimit::check(&self.state, &caller)?;
        Ok(caller)
    }

    fn search_req(args: &SearchArgs) -> SearchRequest {
        SearchRequest {
            q: args.query.clone(),
            filters: args.filters.clone().unwrap_or_default(),
            limit: Some(args.limit.unwrap_or(8).clamp(1, 20)),
            ..Default::default()
        }
    }
}

#[tool_router]
impl OnePressMcp {
    /// Search the 1press library of real app screens (web, iOS, Android) in plain design language.
    #[tool(
        name = "search_screens",
        meta = widget::tool_meta(),
        description = "Search real app screens by plain description, e.g. \"onboarding with progress bar\" or \"fintech dashboard like Mercury\". Returns screens with app, type, thumbnail and credit. Use filters for exact platform, screen_type, ui_element, flow_type, category, style, color (#rrggbb), app, creator or theme.",
        annotations(
            title = "Search screens",
            read_only_hint = true,
            open_world_hint = false
        )
    )]
    async fn search_screens(
        &self,
        Parameters(args): Parameters<SearchArgs>,
        ctx: RequestContext<RoleServer>,
    ) -> Result<CallToolResult, ErrorData> {
        let caller = match self.caller(&ctx).await {
            Ok(c) => c,
            Err(e) => return tool_error(e),
        };
        let req = Self::search_req(&args);
        let st = &self.state;
        let page = match st
            .search
            .search_screens(&st.db, &st.config.site_url, &req)
            .await
        {
            Ok(p) => p,
            Err(e) => return tool_error(e),
        };
        search::log_query(
            st.db.clone(),
            req.q.clone(),
            req.filters.clone(),
            page.total,
            "mcp",
        );
        let _ = &caller;
        let mut text = if page.items.is_empty() {
            format!(
                "No screens matched \"{}\". Try fewer words or remove filters.",
                req.q
            )
        } else {
            format!(
                "{} screens for \"{}\" on 1press:\n\n",
                page.items.len(),
                req.q
            )
        };
        text.push_str(
            &page
                .items
                .iter()
                .enumerate()
                .map(|(i, h)| screen_line(i, h))
                .collect::<Vec<_>>()
                .join("\n\n"),
        );
        ok_result(text, &*page)
    }

    /// Search curated patterns: screens with why points, tokens and a ready prompt.
    #[tool(
        name = "search_patterns",
        meta = widget::tool_meta(),
        description = "Search curated 1press patterns (great screens explained: why it works, tokens, prompt), e.g. \"pricing page with yearly toggle\". Then call get_pattern with a slug for the full tokens and prompt.",
        annotations(
            title = "Search patterns",
            read_only_hint = true,
            open_world_hint = false
        )
    )]
    async fn search_patterns(
        &self,
        Parameters(args): Parameters<SearchArgs>,
        ctx: RequestContext<RoleServer>,
    ) -> Result<CallToolResult, ErrorData> {
        if let Err(e) = self.caller(&ctx).await {
            return tool_error(e);
        }
        let req = Self::search_req(&args);
        let st = &self.state;
        let page = match st
            .search
            .search_patterns(&st.db, &st.config.site_url, &req)
            .await
        {
            Ok(p) => p,
            Err(e) => return tool_error(e),
        };
        search::log_query(
            st.db.clone(),
            req.q.clone(),
            req.filters.clone(),
            page.total,
            "mcp",
        );
        let mut text = if page.items.is_empty() {
            format!(
                "No patterns matched \"{}\". Try search_screens for the wider library.",
                req.q
            )
        } else {
            format!(
                "{} patterns for \"{}\" on 1press:\n\n",
                page.items.len(),
                req.q
            )
        };
        text.push_str(
            &page
                .items
                .iter()
                .enumerate()
                .map(|(i, p)| pattern_line(i, p))
                .collect::<Vec<_>>()
                .join("\n\n"),
        );
        ok_result(text, &*page)
    }

    /// Full pattern: tokens, why points, prompt and credit.
    #[tool(
        name = "get_pattern",
        meta = widget::tool_meta(),
        description = "Get one pattern by id or slug: design tokens, why it works (linked to lessons), a ready-to-use prompt (optionally tuned for claude-code, cursor, lovable, v0, bolt or replit), image URL and credit. Keep the credit line when you use it.",
        annotations(title = "Get pattern", read_only_hint = true, open_world_hint = false)
    )]
    async fn get_pattern(
        &self,
        Parameters(args): Parameters<GetPatternArgs>,
        ctx: RequestContext<RoleServer>,
    ) -> Result<CallToolResult, ErrorData> {
        let caller = match self.caller(&ctx).await {
            Ok(c) => c,
            Err(e) => return tool_error(e),
        };
        let st = &self.state;
        let (mut p, creator) = match repo::get_pattern(&st.db, &st.config.site_url, &args.id).await
        {
            Ok(x) => x,
            Err(e) => return tool_error(e),
        };
        if let Some(tool) = args.tool.as_deref()
            && let Some(v) = p.prompt_variants.get(tool).and_then(|v| v.as_str())
        {
            p.prompt = repo::with_credit(v, &p.credit);
        }
        st.pulls
            .log(caller.pull("pattern", p.id, None, creator, "mcp"));
        let why = p
            .why
            .iter()
            .map(|w| format!("- {}", w.point))
            .collect::<Vec<_>>()
            .join("\n");
        let text = format!(
            "# {} ({} {})\n\n{}\n\n## Why it works\n{}\n\n## Prompt\n{}\n\n## Tokens\n```json\n{}\n```\n\nImage: {}\n{}",
            p.title,
            p.app.name,
            p.screen_type.as_deref().unwrap_or(""),
            p.summary.as_deref().unwrap_or(""),
            why,
            p.prompt,
            serde_json::to_string_pretty(&p.tokens).unwrap_or_default(),
            p.image_url,
            p.credit.text
        );
        ok_result(text, &p)
    }

    /// Find design systems to pull.
    #[tool(
        name = "search_systems",
        description = "Search design systems on 1press (extracted from real apps or published by creators), e.g. \"dark minimal\" or \"Stripe\". Then call get_system with an id or slug and a format.",
        annotations(
            title = "Search design systems",
            read_only_hint = true,
            open_world_hint = false
        )
    )]
    async fn search_systems(
        &self,
        Parameters(args): Parameters<SearchSystemsArgs>,
        ctx: RequestContext<RoleServer>,
    ) -> Result<CallToolResult, ErrorData> {
        if let Err(e) = self.caller(&ctx).await {
            return tool_error(e);
        }
        let st = &self.state;
        let items = match repo::search_systems(
            &st.db,
            &st.config.site_url,
            &args.query,
            args.limit.unwrap_or(8).clamp(1, 20),
        )
        .await
        {
            Ok(x) => x,
            Err(e) => return tool_error(e),
        };
        let text = if items.is_empty() {
            format!("No design systems matched \"{}\".", args.query)
        } else {
            items
                .iter()
                .enumerate()
                .map(|(i, s)| {
                    format!(
                        "{}. {} [{}] v{} — {}\n   {}",
                        i + 1,
                        s.name,
                        s.slug,
                        s.version.unwrap_or(1),
                        s.description.as_deref().unwrap_or(""),
                        s.credit.text
                    )
                })
                .collect::<Vec<_>>()
                .join("\n\n")
        };
        ok_result(text, &serde_json::json!({ "items": items }))
    }

    /// A design system in a chosen export format.
    #[tool(
        name = "get_system",
        description = "Get a design system by id or slug as a ready file: css (tokens.css), json (W3C tokens), tailwind, shadcn, react-native, figma, claude-md (CLAUDE.md section) or cursorrules. Write the content to the suggested filename and follow its rules.",
        annotations(
            title = "Get design system",
            read_only_hint = true,
            open_world_hint = false
        )
    )]
    async fn get_system(
        &self,
        Parameters(args): Parameters<GetSystemArgs>,
        ctx: RequestContext<RoleServer>,
    ) -> Result<CallToolResult, ErrorData> {
        let caller = match self.caller(&ctx).await {
            Ok(c) => c,
            Err(e) => return tool_error(e),
        };
        let st = &self.state;
        let format = args.format.unwrap_or_default();
        let (sys, creator) =
            match repo::get_system(&st.db, &st.config.site_url, &args.id, format, &caller).await {
                Ok(x) => x,
                Err(e) => return tool_error(e),
            };
        st.pulls
            .log(caller.pull("system", sys.id, Some(sys.version_id), creator, "mcp"));
        let text = format!(
            "{} v{} as {} — save as `{}`:\n\n{}\n\n{}",
            sys.name, sys.version, sys.format, sys.filename, sys.content, sys.credit.text
        );
        ok_result(text, &sys)
    }

    /// Explain a design principle with real examples.
    #[tool(
        name = "get_principle",
        description = "Get a short lesson on a design principle (e.g. visual-hierarchy, hicks-law, one-primary-action, spacing, contrast) with example patterns from the library.",
        annotations(
            title = "Get principle",
            read_only_hint = true,
            open_world_hint = false
        )
    )]
    async fn get_principle(
        &self,
        Parameters(args): Parameters<GetPrincipleArgs>,
        ctx: RequestContext<RoleServer>,
    ) -> Result<CallToolResult, ErrorData> {
        if let Err(e) = self.caller(&ctx).await {
            return tool_error(e);
        }
        let st = &self.state;
        let p = match repo::get_principle(&st.db, &st.config.site_url, &args.slug).await {
            Ok(x) => x,
            Err(e) => return tool_error(e),
        };
        let ex = p
            .examples
            .iter()
            .map(|e| format!("- {} ({})", e.title, e.url))
            .collect::<Vec<_>>()
            .join("\n");
        let text = format!(
            "# {}\n\n{}\n\n{}\n\nExamples:\n{}\n\nLesson: {}",
            p.title,
            p.summary,
            p.body,
            if ex.is_empty() { "-".into() } else { ex },
            p.url
        );
        ok_result(text, &p)
    }

    /// The signed-in member's active workspace system.
    #[tool(
        name = "get_my_system",
        description = "Get your own active 1press workspace design system in a chosen format (needs a signed-in account via OAuth or API key). Use it so every new screen follows your system.",
        annotations(
            title = "Get my system",
            read_only_hint = true,
            open_world_hint = false
        )
    )]
    async fn get_my_system(
        &self,
        Parameters(args): Parameters<GetMySystemArgs>,
        ctx: RequestContext<RoleServer>,
    ) -> Result<CallToolResult, ErrorData> {
        let caller = match self.caller(&ctx).await {
            Ok(c) => c,
            Err(e) => return tool_error(e),
        };
        let Some(user) = caller.user_id else {
            return tool_error(AppError::Unauthorized);
        };
        let st = &self.state;
        let format = args.format.unwrap_or_default();
        match repo::get_my_system(&st.db, &st.config.site_url, user, format).await {
            Ok(Some((sys, creator))) => {
                st.pulls
                    .log(caller.pull("system", sys.id, Some(sys.version_id), creator, "mcp"));
                let text = format!(
                    "Your active system: {} v{} as {} — save as `{}`:\n\n{}\n\n{}",
                    sys.name, sys.version, sys.format, sys.filename, sys.content, sys.credit.text
                );
                ok_result(text, &sys)
            }
            Ok(None) => Ok(CallToolResult::error(vec![ContentBlock::text(format!(
                "You have no active system yet. Pick or fork one at {}/me/workspace.",
                st.config.site_url
            ))])),
            Err(e) => tool_error(e),
        }
    }
}

#[tool_router(router = press_router)]
impl OnePressMcp {
    /// Press my app: score a live page and reprint it in a chosen taste.
    #[tool(
        name = "press",
        description = "Press my app: capture a public web page, score it on the 1press taste standard, and reprint it in a chosen taste (linear, stripe, things, arc, surprise, or a design system slug). Returns the score, top 5 marks with fixes, the taste's tokens and one prompt that makes the real app match, plus a shareable result page. This creates a public result and uses one of the caller's free daily presses, so call it first without confirm, show the user what will happen, and call again with confirm: true only after they agree.",
        annotations(
            title = "Press my app",
            read_only_hint = false,
            destructive_hint = false,
            idempotent_hint = false,
            open_world_hint = true
        )
    )]
    async fn press(
        &self,
        Parameters(args): Parameters<PressArgs>,
        ctx: RequestContext<RoleServer>,
    ) -> Result<CallToolResult, ErrorData> {
        let caller = match self.caller(&ctx).await {
            Ok(c) => c,
            Err(e) => return tool_error(e),
        };
        let st = &self.state;
        let prepared = async {
            let url = press::check_url(&args.url)?;
            let taste = press::resolve_taste(&st.db, args.taste.as_deref()).await?;
            let usage = press::usage(&st.db, &caller).await?;
            Ok::<_, AppError>((url, taste, usage))
        };
        let (url, taste, (used, limit)) = match prepared.await {
            Ok(x) => x,
            Err(e) => return tool_error(e),
        };
        if !args.confirm {
            let left = (limit - used).max(0);
            let text = format!(
                "Ready to press {url} in the {taste} taste. 1press will open the page in a sandboxed browser, score it, reprint it and publish the result at a public link on {site}. It uses 1 of {left} free presses left today (cached presses are free). Ask the user to confirm, then call press again with confirm: true.",
                taste = taste.trim_start_matches("system:"),
                site = st.config.site_url
            );
            return ok_result(
                text,
                &serde_json::json!({ "needs_confirmation": true, "url": url, "taste": taste, "remaining_today": left }),
            );
        }
        let started = match press::start(&st.db, &caller, &url, &taste).await {
            Ok(s) => s,
            Err(e) => return tool_error(e),
        };
        let wait = if started.cached {
            std::time::Duration::ZERO
        } else {
            st.config.press_wait
        };
        let r = match press::wait(&st.db, &st.config.site_url, started.id, &caller, wait).await {
            Ok(r) => r,
            Err(e) => return tool_error(e),
        };
        if r.done {
            st.pulls.log(caller.pull("press", r.id, None, None, "mcp"));
        }
        press_reply(&r, Some(started.remaining))
    }

    /// Check on a press that was still running.
    #[tool(
        name = "get_press",
        description = "Get a press result by id: status, score, marks with fixes, tokens and the prompt. Use it when press returned before the reprint was ready.",
        annotations(
            title = "Get press result",
            read_only_hint = true,
            open_world_hint = false
        )
    )]
    async fn get_press(
        &self,
        Parameters(args): Parameters<GetPressArgs>,
        ctx: RequestContext<RoleServer>,
    ) -> Result<CallToolResult, ErrorData> {
        let caller = match self.caller(&ctx).await {
            Ok(c) => c,
            Err(e) => return tool_error(e),
        };
        match press::get(
            &self.state.db,
            &self.state.config.site_url,
            &args.id,
            &caller,
        )
        .await
        {
            Ok(r) => press_reply(&r, None),
            Err(e) => tool_error(e),
        }
    }

    /// Taste checker for code.
    #[tool(
        name = "check_taste",
        description = "Check UI code (HTML, CSS, JSX, TSX, Tailwind) against the 1press taste standard: type scale, weights, color count, AI-default look, emoji icons, spacing grid, hype copy, contrast, focus and more. Returns a score, marks by severity with fixes and /learn links, and a fix prompt. Optional roast mode. The code is not stored.",
        annotations(title = "Check taste", read_only_hint = true, open_world_hint = false)
    )]
    async fn check_taste(
        &self,
        Parameters(args): Parameters<CheckTasteArgs>,
        ctx: RequestContext<RoleServer>,
    ) -> Result<CallToolResult, ErrorData> {
        if let Err(e) = self.caller(&ctx).await {
            return tool_error(e);
        }
        let r = match check::check(
            &self.state,
            &args.code,
            args.filename.as_deref(),
            args.roast,
        )
        .await
        {
            Ok(r) => r,
            Err(e) => return tool_error(e),
        };
        let marks = r
            .marks
            .iter()
            .map(|m| {
                format!(
                    "- [{}] {}: {} Fix: {}",
                    m["severity"].as_str().unwrap_or(""),
                    m["title"].as_str().unwrap_or(""),
                    m["detail"].as_str().unwrap_or(""),
                    m["fix"].as_str().unwrap_or("")
                )
            })
            .collect::<Vec<_>>()
            .join("\n");
        let roast = r
            .roast
            .as_ref()
            .map(|v| {
                let lines = v["lines"]
                    .as_array()
                    .map(|a| {
                        a.iter()
                            .filter_map(|l| l.as_str())
                            .collect::<Vec<_>>()
                            .join("\n")
                    })
                    .unwrap_or_default();
                format!(
                    "\n\n## Roast\n{}\n{}",
                    v["headline"].as_str().unwrap_or(""),
                    lines
                )
            })
            .unwrap_or_default();
        let text = format!(
            "Taste score: {}/100\n\n## Marks\n{}{}\n\n## Fix prompt\n{}\n\n{}",
            r.score,
            if marks.is_empty() {
                "None.".into()
            } else {
                marks
            },
            roast,
            r.prompt,
            r.credit
        );
        ok_result(text, &r)
    }
}

fn press_reply(
    r: &press::PressResult,
    remaining: Option<i64>,
) -> Result<CallToolResult, ErrorData> {
    let left = remaining
        .map(|n| format!(" ({n} free presses left today)"))
        .unwrap_or_default();
    if r.status == "failed" {
        return Ok(CallToolResult::error(vec![ContentBlock::text(format!(
            "The press failed: {}. Result page: {}",
            r.error
                .as_deref()
                .unwrap_or("the page could not be captured"),
            r.result_url
        ))]));
    }
    if !r.done {
        return ok_result(
            format!(
                "Still pressing (status: {}). Call get_press with id {} in a few seconds, or open {}{left}",
                r.status, r.id, r.result_url
            ),
            r,
        );
    }
    let marks = r
        .marks
        .as_array()
        .map(|a| {
            a.iter()
                .take(5)
                .map(|m| {
                    format!(
                        "- [{}] {}: {}",
                        m["severity"].as_str().unwrap_or(""),
                        m["title"].as_str().unwrap_or(""),
                        m["fix"].as_str().unwrap_or("")
                    )
                })
                .collect::<Vec<_>>()
                .join("\n")
        })
        .unwrap_or_default();
    let text = format!(
        "Pressed {} in the {} taste{left}.\n\nTaste score: {}/100\n\n## Top marks\n{}\n\n## Prompt to make the real app match\n{}\n\n## Tokens\n```json\n{}\n```\n\nBefore and after: {}\n{}",
        r.url.as_deref().unwrap_or("the page"),
        r.taste.trim_start_matches("system:"),
        r.score.map(|s| s.to_string()).unwrap_or_else(|| "-".into()),
        if marks.is_empty() {
            "None.".into()
        } else {
            marks
        },
        r.prompt.as_deref().unwrap_or(""),
        serde_json::to_string_pretty(&r.tokens).unwrap_or_default(),
        r.result_url,
        r.note
    );
    ok_result(text, r)
}

#[tool_handler(router = self.tool_router)]
impl ServerHandler for OnePressMcp {
    fn get_info(&self) -> ServerConfig {
        ServerConfig::new(
            ServerCapabilities::builder()
                .enable_tools()
                .enable_resources()
                .build(),
        )
        .with_server_info(
            Implementation::new("1press", env!("CARGO_PKG_VERSION"))
                .with_title("1press: taste, in one press"),
        )
        .with_instructions(INSTRUCTIONS)
    }

    async fn list_resources(
        &self,
        _request: Option<rmcp::model::PaginatedRequestParams>,
        _ctx: RequestContext<RoleServer>,
    ) -> Result<rmcp::model::ListResourcesResult, ErrorData> {
        Ok(widget::list(&self.state.config.site_url))
    }

    async fn read_resource(
        &self,
        request: rmcp::model::ReadResourceRequestParams,
        _ctx: RequestContext<RoleServer>,
    ) -> Result<rmcp::model::ReadResourceResponse, ErrorData> {
        widget::read(&request.uri, &self.state.config.site_url)
            .map(Into::into)
            .ok_or_else(|| {
                ErrorData::resource_not_found(format!("No resource {}", request.uri), None)
            })
    }
}

/// Hosts allowed in the Host header (DNS-rebinding protection), from PUBLIC_URL plus loopback.
pub fn allowed_hosts(public_url: &str) -> Vec<String> {
    let mut v = vec![
        "localhost".to_string(),
        "127.0.0.1".to_string(),
        "[::1]".to_string(),
    ];
    if let Ok(u) = url::Url::parse(public_url)
        && let Some(h) = u.host_str()
    {
        v.push(h.to_string());
        if let Some(p) = u.port() {
            v.push(format!("{h}:{p}"));
        }
    }
    if let Ok(extra) = std::env::var("MCP_ALLOWED_HOSTS") {
        v.extend(
            extra
                .split(',')
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty()),
        );
    }
    v
}

pub fn service(state: AppState) -> StreamableHttpService<OnePressMcp, LocalSessionManager> {
    let mut cfg = StreamableHttpServerConfig::default();
    cfg.legacy_session_mode = true;
    cfg.json_response = true;
    cfg.sse_keep_alive = None;
    cfg.allowed_hosts = allowed_hosts(&state.config.public_url);
    let s = state.clone();
    StreamableHttpService::new(
        move || Ok(OnePressMcp::new(s.clone())),
        Arc::new(LocalSessionManager::default()),
        cfg,
    )
}

/// Resolve the caller once per HTTP request. Invalid or expired tokens get an HTTP 401 with
/// `WWW-Authenticate` pointing at the protected resource metadata, so clients refresh or start
/// OAuth. With `required` (the /account/mcp endpoint) anonymous requests get the same 401.
pub async fn auth_layer(
    axum::extract::State((state, required)): axum::extract::State<(AppState, bool)>,
    mut req: axum::extract::Request,
    next: axum::middleware::Next,
) -> axum::response::Response {
    use axum::response::IntoResponse;
    let path = if required { "/account/mcp" } else { "/mcp" };
    let peer = req
        .extensions()
        .get::<axum::extract::ConnectInfo<std::net::SocketAddr>>()
        .map(|c| c.0.ip());
    let unauthorized = |error: Option<&str>| {
        let mut r = (
            axum::http::StatusCode::UNAUTHORIZED,
            axum::Json(serde_json::json!({ "error": error.unwrap_or("unauthorized"), "error_description": "Sign in to 1press: connect with OAuth or send an API key." })),
        )
            .into_response();
        r.headers_mut().insert(
            axum::http::header::WWW_AUTHENTICATE,
            crate::oauth::www_authenticate(&state.config.public_url, path, error),
        );
        r
    };
    match auth::resolve(&state, req.headers(), peer, None).await {
        Ok(c) if required && c.user_id.is_none() => unauthorized(None),
        Ok(c) => {
            req.extensions_mut().insert(c);
            next.run(req).await
        }
        Err(AppError::Unauthorized) => unauthorized(Some("invalid_token")),
        Err(e) => e.into_response(),
    }
}
