use onepress_mcp::{AppState, config::Config, init_tracing, router, state::connect_lazy};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    init_tracing();
    let config = Config::from_env()?;
    if config.sentry_dsn.is_some() {
        tracing::warn!(
            "SENTRY_DSN is set but Sentry is not wired yet; errors go to structured logs"
        );
    }
    let db = connect_lazy(&config)?;
    let state = AppState::new(config.clone(), db);
    let sweeper = state.clone();
    tokio::spawn(async move {
        let mut tick = tokio::time::interval(std::time::Duration::from_secs(60));
        let mut n: u64 = 0;
        loop {
            tick.tick().await;
            sweeper.limits.sweep();
            n += 1;
            if n % 60 == 1 {
                onepress_mcp::oauth::prune(&sweeper.db).await;
            }
        }
    });
    let app = router(state.clone());
    let listener = tokio::net::TcpListener::bind(config.bind).await?;
    tracing::info!(addr = %config.bind, "1press service listening");
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<std::net::SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown_signal())
    .await?;
    let written = state.pulls.flush().await;
    tracing::info!(pulls = written, "shut down cleanly");
    Ok(())
}

async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };
    #[cfg(unix)]
    let term = async {
        if let Ok(mut s) = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        {
            s.recv().await;
        }
    };
    #[cfg(not(unix))]
    let term = std::future::pending::<()>();
    tokio::select! { _ = ctrl_c => {}, _ = term => {} }
}
