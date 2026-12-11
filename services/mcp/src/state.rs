//! Shared application state handed to every handler.

use std::sync::Arc;

use sqlx::{PgPool, postgres::PgPoolOptions};

use crate::{config::Config, pulls::PullLogger, ratelimit::Limits, search::SearchEngine};

#[derive(Clone)]
pub struct AppState {
    pub inner: Arc<Inner>,
}

pub struct Inner {
    pub config: Config,
    pub db: PgPool,
    pub started: std::time::Instant,
    pub search: SearchEngine,
    pub pulls: PullLogger,
    pub limits: Limits,
    pub http: reqwest::Client,
}

impl std::ops::Deref for AppState {
    type Target = Inner;
    fn deref(&self) -> &Inner {
        &self.inner
    }
}

impl AppState {
    /// Must be called inside a tokio runtime (starts the pull writer).
    pub fn new(config: Config, db: PgPool) -> Self {
        let search = SearchEngine::new(config.cache_ttl);
        let pulls = PullLogger::spawn(db.clone(), config.pull_flush_interval);
        let limits = Limits::new(config.anon_per_minute, config.keyed_per_minute);
        let http = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(60))
            .user_agent(concat!("1press-mcp/", env!("CARGO_PKG_VERSION")))
            .build()
            .unwrap_or_default();
        Self {
            inner: Arc::new(Inner {
                config,
                db,
                started: std::time::Instant::now(),
                search,
                pulls,
                limits,
                http,
            }),
        }
    }
}

/// Lazy pool: the service starts even when the database is briefly down; /health reports it.
pub fn connect_lazy(config: &Config) -> Result<PgPool, sqlx::Error> {
    PgPoolOptions::new()
        .max_connections(config.db_max_connections)
        .acquire_timeout(std::time::Duration::from_secs(3))
        .connect_lazy(&config.database_url)
}
