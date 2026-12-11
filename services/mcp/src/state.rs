//! Shared application state handed to every handler.

use std::sync::Arc;

use sqlx::{PgPool, postgres::PgPoolOptions};

use crate::{config::Config, search::SearchEngine};

#[derive(Clone)]
pub struct AppState {
    pub inner: Arc<Inner>,
}

pub struct Inner {
    pub config: Config,
    pub db: PgPool,
    pub started: std::time::Instant,
    pub search: SearchEngine,
}

impl std::ops::Deref for AppState {
    type Target = Inner;
    fn deref(&self) -> &Inner {
        &self.inner
    }
}

impl AppState {
    pub fn new(config: Config, db: PgPool) -> Self {
        let search = SearchEngine::new(config.cache_ttl);
        Self {
            inner: Arc::new(Inner {
                config,
                db,
                started: std::time::Instant::now(),
                search,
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
