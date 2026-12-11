//! REST API under /v1 (CLAUDE.md section 22). Mirrors the MCP tools.

use axum::{
    Json,
    extract::{Query, State},
    http::{HeaderMap, HeaderValue},
    response::{IntoResponse, Response},
};
use serde::Deserialize;
use utoipa::IntoParams;

use crate::{
    error::AppResult,
    search::{self, Filters, SearchRequest, Sort},
    state::AppState,
};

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
    responses((status = 200, description = "Matching screens", body = search::ScreenPage)))]
pub async fn search_screens(
    State(st): State<AppState>,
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
    responses((status = 200, description = "Matching patterns", body = search::PatternPage)))]
pub async fn search_patterns(
    State(st): State<AppState>,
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
