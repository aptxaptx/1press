//! REST API under /v1 (CLAUDE.md section 22). Mirrors the MCP tools.

use axum::{
    Json,
    extract::{ConnectInfo, FromRequestParts, Path, Query, State},
    http::{HeaderMap, HeaderValue, request::Parts},
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Serialize};
use utoipa::{
    IntoParams, Modify, OpenApi, ToSchema,
    openapi::security::{HttpAuthScheme, HttpBuilder, SecurityScheme},
};

use crate::{
    auth,
    error::{AppError, AppResult},
    export::Format,
    models::{PatternDetail, Principle, SystemExport, SystemHit},
    ratelimit,
    repo::{self, Caller},
    search::{self, Filters, SearchRequest, Sort},
    state::AppState,
};

/// The resolved and rate-limited caller of a /v1 request. Invalid keys get 401, callers over
/// their limit get 429 with Retry-After.
pub struct Authed(pub Caller);

impl FromRequestParts<AppState> for Authed {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, st: &AppState) -> Result<Self, AppError> {
        let peer = parts
            .extensions
            .get::<ConnectInfo<std::net::SocketAddr>>()
            .map(|c| c.0.ip());
        let caller = auth::resolve(st, &parts.headers, peer, None).await?;
        ratelimit::check(st, &caller)?;
        Ok(Self(caller))
    }
}

/// Flat query-string form of a search request.
#[derive(Debug, Default, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct SearchParams {
    /// Plain-language query.
    pub q: Option<String>,
    pub platform: Option<String>,
    pub screen_type: Option<String>,
    pub ui_element: Option<String>,
    pub flow_type: Option<String>,
    pub category: Option<String>,
    pub style: Option<String>,
    pub color: Option<String>,
    pub app: Option<String>,
    pub creator: Option<String>,
    pub theme: Option<String>,
    pub captured_after: Option<String>,
    pub captured_before: Option<String>,
    /// relevance, new, trending or most_pulled.
    pub sort: Option<Sort>,
    pub limit: Option<u32>,
    pub offset: Option<u32>,
}

impl From<SearchParams> for SearchRequest {
    fn from(p: SearchParams) -> Self {
        let clean = |v: Option<String>| v.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
        SearchRequest {
            q: p.q.unwrap_or_default(),
            filters: Filters {
                platform: clean(p.platform),
                screen_type: clean(p.screen_type),
                ui_element: clean(p.ui_element),
                flow_type: clean(p.flow_type),
                category: clean(p.category),
                style: clean(p.style),
                color: clean(p.color),
                app: clean(p.app),
                creator: clean(p.creator),
                theme: clean(p.theme),
                captured_after: clean(p.captured_after),
                captured_before: clean(p.captured_before),
            },
            sort: p.sort.unwrap_or_default(),
            limit: p.limit,
            offset: p.offset,
        }
    }
}

fn timed<T: serde::Serialize>(body: &T, took_ms: f64, cached: bool) -> Response {
    let mut headers = HeaderMap::new();
    let desc = if cached { "cache" } else { "search" };
    if let Ok(v) = HeaderValue::from_str(&format!("{desc};dur={took_ms:.2}")) {
        headers.insert("server-timing", v);
    }
    headers.insert(
        "cache-control",
        HeaderValue::from_static("public, max-age=30"),
    );
    (headers, Json(body)).into_response()
}

/// Search screens.
#[utoipa::path(get, path = "/v1/search", params(SearchParams), tag = "search",
    responses((status = 200, description = "Matching screens", body = search::ScreenPage),
        (status = 429, description = "Rate limited; see Retry-After", body = ErrorBody)))]
pub async fn search_screens(
    State(st): State<AppState>,
    _caller: Authed,
    Query(p): Query<SearchParams>,
) -> AppResult<Response> {
    let req: SearchRequest = p.into();
    let page = st
        .search
        .search_screens(&st.db, &st.config.site_url, &req)
        .await?;
    if !page.cached {
        search::log_query(
            st.db.clone(),
            req.q.clone(),
            req.filters.clone(),
            page.total,
            "api",
        );
    }
    Ok(timed(&*page, page.took_ms, page.cached))
}

/// Search curated patterns.
#[utoipa::path(get, path = "/v1/patterns", params(SearchParams), tag = "patterns",
    responses((status = 200, description = "Matching patterns", body = search::PatternPage),
        (status = 429, description = "Rate limited; see Retry-After", body = ErrorBody)))]
pub async fn search_patterns(
    State(st): State<AppState>,
    _caller: Authed,
    Query(p): Query<SearchParams>,
) -> AppResult<Response> {
    let req: SearchRequest = p.into();
    let page = st
        .search
        .search_patterns(&st.db, &st.config.site_url, &req)
        .await?;
    if !page.cached {
        search::log_query(
            st.db.clone(),
            req.q.clone(),
            req.filters.clone(),
            page.total,
            "api",
        );
    }
    Ok(timed(&*page, page.took_ms, page.cached))
}

fn private(body: impl IntoResponse) -> Response {
    let mut r = body.into_response();
    r.headers_mut().insert(
        "cache-control",
        HeaderValue::from_static("private, no-store"),
    );
    r
}

/// Error body shared by every endpoint.
#[derive(Serialize, ToSchema)]
pub struct ErrorBody {
    pub error: ErrorDetail,
}

#[derive(Serialize, ToSchema)]
pub struct ErrorDetail {
    /// not_found, bad_request, unauthorized, rate_limited, upstream_unavailable or internal.
    pub code: String,
    pub message: String,
}

#[derive(Debug, Default, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct PatternParams {
    /// Tune the prompt for a tool: claude-code, cursor, lovable, v0, bolt or replit.
    pub tool: Option<String>,
}

/// Get one pattern by id or slug. Logged as a pull credited to its creator.
#[utoipa::path(get, path = "/v1/patterns/{id}", tag = "patterns",
    params(("id" = String, Path, description = "Pattern id or slug"), PatternParams),
    responses((status = 200, description = "Pattern", body = PatternDetail),
        (status = 404, description = "Not found", body = ErrorBody)))]
pub async fn get_pattern(
    State(st): State<AppState>,
    Authed(caller): Authed,
    Path(id): Path<String>,
    Query(p): Query<PatternParams>,
) -> AppResult<Response> {
    let (mut pattern, creator) = repo::get_pattern(&st.db, &st.config.site_url, &id).await?;
    if let Some(tool) = p.tool.as_deref()
        && let Some(v) = pattern.prompt_variants.get(tool).and_then(|v| v.as_str())
    {
        pattern.prompt = repo::with_credit(v, &pattern.credit);
    }
    st.pulls
        .log(caller.pull("pattern", pattern.id, None, creator, "api"));
    Ok(private(Json(pattern)))
}

#[derive(Debug, Default, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct SystemSearchParams {
    pub q: Option<String>,
    pub limit: Option<u32>,
}

#[derive(Serialize, ToSchema)]
pub struct SystemList {
    pub items: Vec<SystemHit>,
}

/// Search public design systems.
#[utoipa::path(get, path = "/v1/systems", tag = "systems", params(SystemSearchParams),
    responses((status = 200, description = "Systems", body = SystemList)))]
pub async fn search_systems(
    State(st): State<AppState>,
    _caller: Authed,
    Query(p): Query<SystemSearchParams>,
) -> AppResult<Response> {
    let items = repo::search_systems(
        &st.db,
        &st.config.site_url,
        p.q.as_deref().unwrap_or(""),
        p.limit.unwrap_or(20).clamp(1, 50),
    )
    .await?;
    let mut r = Json(SystemList { items }).into_response();
    r.headers_mut().insert(
        "cache-control",
        HeaderValue::from_static("public, max-age=60"),
    );
    Ok(r)
}

#[derive(Debug, Default, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct FormatParams {
    /// css (default), json, tailwind, shadcn, react-native, figma, claude-md or cursorrules.
    pub format: Option<String>,
}

fn format_of(p: &FormatParams) -> AppResult<Format> {
    match p.format.as_deref() {
        None | Some("") => Ok(Format::default()),
        Some(f) => Format::parse(f).ok_or_else(|| {
            AppError::BadRequest(format!(
                "Unknown format {f}. Use css, json, tailwind, shadcn, react-native, figma, claude-md or cursorrules."
            ))
        }),
    }
}

/// A design system in an export format. Private systems are visible to their owner only.
#[utoipa::path(get, path = "/v1/systems/{id}", tag = "systems",
    params(("id" = String, Path, description = "System id or slug"), FormatParams),
    responses((status = 200, description = "System export", body = SystemExport),
        (status = 404, description = "Not found", body = ErrorBody)))]
pub async fn get_system(
    State(st): State<AppState>,
    Authed(caller): Authed,
    Path(id): Path<String>,
    Query(p): Query<FormatParams>,
) -> AppResult<Response> {
    let format = format_of(&p)?;
    let (sys, creator) =
        repo::get_system(&st.db, &st.config.site_url, &id, format, &caller).await?;
    st.pulls
        .log(caller.pull("system", sys.id, Some(sys.version_id), creator, "api"));
    Ok(private(Json(sys)))
}

/// The caller's active workspace system. Needs an API key or OAuth token.
#[utoipa::path(get, path = "/v1/me/system", tag = "systems", params(FormatParams),
    security(("bearer" = [])),
    responses((status = 200, description = "System export", body = SystemExport),
        (status = 401, description = "No credentials", body = ErrorBody),
        (status = 404, description = "No active system", body = ErrorBody)))]
pub async fn get_my_system(
    State(st): State<AppState>,
    Authed(caller): Authed,
    Query(p): Query<FormatParams>,
) -> AppResult<Response> {
    let user = caller.user_id.ok_or(AppError::Unauthorized)?;
    let format = format_of(&p)?;
    let (sys, creator) = repo::get_my_system(&st.db, &st.config.site_url, user, format)
        .await?
        .ok_or(AppError::NotFound)?;
    st.pulls
        .log(caller.pull("system", sys.id, Some(sys.version_id), creator, "api"));
    Ok(private(Json(sys)))
}

/// A lesson summary for a design principle.
#[utoipa::path(get, path = "/v1/principles/{slug}", tag = "learn",
    params(("slug" = String, Path, description = "Principle or lesson slug")),
    responses((status = 200, description = "Principle", body = Principle),
        (status = 404, description = "Not found", body = ErrorBody)))]
pub async fn get_principle(
    State(st): State<AppState>,
    _caller: Authed,
    Path(slug): Path<String>,
) -> AppResult<Response> {
    let p = repo::get_principle(&st.db, &st.config.site_url, &slug).await?;
    let mut r = Json(p).into_response();
    r.headers_mut().insert(
        "cache-control",
        HeaderValue::from_static("public, max-age=300"),
    );
    Ok(r)
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct PressBody {
    /// Public link to press.
    pub url: String,
    /// linear, stripe, things, arc, surprise (default) or a design system slug.
    pub taste: Option<String>,
    /// Seconds to wait for the result, 0 to 45 (default 0: return at once and poll GET /v1/press/{id}).
    pub wait: Option<u64>,
}

/// Press my app: queue a press of a public page (uses one free daily press unless cached).
#[utoipa::path(post, path = "/v1/press", tag = "press", request_body = PressBody,
    responses((status = 200, description = "Press result or progress", body = crate::press::PressResult),
        (status = 400, description = "Invalid link or taste, or daily limit reached", body = ErrorBody)))]
pub async fn press(
    State(st): State<AppState>,
    Authed(caller): Authed,
    Json(b): Json<PressBody>,
) -> AppResult<Response> {
    let url = crate::press::check_url(&b.url)?;
    let taste = crate::press::resolve_taste(&st.db, b.taste.as_deref()).await?;
    let started = crate::press::start(&st.db, &caller, &url, &taste).await?;
    let wait = std::time::Duration::from_secs(b.wait.unwrap_or(0).min(45));
    let r = crate::press::wait(&st.db, &st.config.site_url, started.id, &caller, wait).await?;
    if r.done {
        st.pulls.log(caller.pull("press", r.id, None, None, "api"));
    }
    Ok(private(Json(r)))
}

/// A press result by id (public presses, or your own).
#[utoipa::path(get, path = "/v1/press/{id}", tag = "press",
    params(("id" = String, Path, description = "Press id")),
    responses((status = 200, description = "Press", body = crate::press::PressResult),
        (status = 404, description = "Not found", body = ErrorBody)))]
pub async fn get_press(
    State(st): State<AppState>,
    Authed(caller): Authed,
    Path(id): Path<String>,
) -> AppResult<Response> {
    let r = crate::press::get(&st.db, &st.config.site_url, &id, &caller).await?;
    Ok(private(Json(r)))
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CheckBody {
    /// HTML, CSS, JSX, TSX or Tailwind. Not stored.
    pub code: String,
    pub filename: Option<String>,
    #[serde(default)]
    pub roast: bool,
}

/// Taste checker: score code against the taste standard.
#[utoipa::path(post, path = "/v1/check", tag = "check", request_body = CheckBody,
    responses((status = 200, description = "Score, marks and fix prompt", body = crate::check::CheckResult),
        (status = 400, description = "Empty or too large", body = ErrorBody)))]
pub async fn check(
    State(st): State<AppState>,
    _caller: Authed,
    Json(b): Json<CheckBody>,
) -> AppResult<Response> {
    let r = crate::check::check(&st, &b.code, b.filename.as_deref(), b.roast).await?;
    Ok(private(Json(r)))
}

struct BearerAuth;

impl Modify for BearerAuth {
    fn modify(&self, api: &mut utoipa::openapi::OpenApi) {
        let c = api.components.get_or_insert_with(Default::default);
        c.add_security_scheme(
            "bearer",
            SecurityScheme::Http(
                HttpBuilder::new()
                    .scheme(HttpAuthScheme::Bearer)
                    .description(Some(
                        "An API key (1p_...) from https://1press.com/me/keys or an OAuth access token. Optional: anonymous calls get a lower rate limit.",
                    ))
                    .build(),
            ),
        );
    }
}

#[derive(OpenApi)]
#[openapi(
    info(
        title = "1press API",
        description = "Search and pull credited, real-world UI: screens, patterns, design systems and principles. Every response carries credit and a link back to 1press. Anonymous calls are rate limited; send an API key as a Bearer token for higher limits.",
        license(name = "Content credited to its creators; see https://1press.com/terms")
    ),
    servers((url = "https://mcp.1press.com")),
    paths(search_screens, search_patterns, get_pattern, search_systems, get_system, get_my_system, get_principle, press, get_press, check),
    components(schemas(ErrorBody, ErrorDetail, SystemList, PressBody, CheckBody)),
    modifiers(&BearerAuth),
    tags((name = "search"), (name = "patterns"), (name = "systems"), (name = "learn"), (name = "press"), (name = "check"))
)]
pub struct ApiDoc;

/// The OpenAPI document.
pub async fn openapi() -> Response {
    let mut r = Json(ApiDoc::openapi()).into_response();
    r.headers_mut().insert(
        "cache-control",
        HeaderValue::from_static("public, max-age=3600"),
    );
    r
}
