//! 1press MCP, REST API and search service (CLAUDE.md section 22).

pub mod api;
pub mod auth;
pub mod check;
pub mod config;
pub mod error;
pub mod export;
pub mod health;
pub mod mcp;
pub mod models;
pub mod press;
pub mod pulls;
pub mod ratelimit;
pub mod repo;
pub mod search;
pub mod state;

use axum::{
    Router,
    routing::{get, post},
};
use tower_http::{cors::CorsLayer, trace::TraceLayer};

pub use state::AppState;

/// Build the full HTTP router. Kept free of I/O so tests can mount it on any listener.
pub fn router(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health::health))
        .route("/v1/search", get(api::search_screens))
        .route("/v1/patterns", get(api::search_patterns))
        .route("/v1/patterns/{id}", get(api::get_pattern))
        .route("/v1/systems", get(api::search_systems))
        .route("/v1/systems/{id}", get(api::get_system))
        .route("/v1/me/system", get(api::get_my_system))
        .route("/v1/principles/{slug}", get(api::get_principle))
        .route("/v1/press", post(api::press))
        .route("/v1/press/{id}", get(api::get_press))
        .route("/v1/check", post(api::check))
        .route("/v1/openapi.json", get(api::openapi))
        .nest_service("/mcp", mcp::service(state.clone()))
        .layer(CorsLayer::permissive())
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

/// JSON logs in production, readable logs in development.
pub fn init_tracing() {
    use tracing_subscriber::{EnvFilter, fmt};
    let filter =
        EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info,sqlx=warn"));
    if std::env::var("LOG_FORMAT").as_deref() == Ok("pretty") {
        let _ = fmt().with_env_filter(filter).try_init();
    } else {
        let _ = fmt()
            .json()
            .with_env_filter(filter)
            .with_current_span(false)
            .try_init();
    }
}
