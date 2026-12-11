#![allow(dead_code)]
//! Test harness: a fresh database per test binary with every migration and the seed fixture.

use std::path::PathBuf;

use tokio::sync::OnceCell;

use onepress_mcp::{AppState, config::Config};
use sqlx::{AssertSqlSafe, Connection, Executor, PgConnection, PgPool, postgres::PgPoolOptions};

fn repo_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .canonicalize()
        .unwrap()
}

fn admin_url() -> String {
    std::env::var("TEST_DATABASE_ADMIN_URL")
        .unwrap_or_else(|_| "postgres://postgres@127.0.0.1:54322/postgres".into())
}

static DB_URL: OnceCell<String> = OnceCell::const_new();

/// Create (once per binary) a database with the shim, every migration and the seed.
pub async fn database_url() -> String {
    DB_URL.get_or_init(create_database).await.clone()
}

async fn create_database() -> String {
    let name = format!("onepress_mcp_t_{}_{}", std::process::id(), rand_suffix());
    let admin = admin_url();
    let mut conn = PgConnection::connect(&admin)
        .await
        .expect("local Postgres must be running (scripts/pg.sh start)");
    drop_stale(&mut conn).await;
    conn.execute(AssertSqlSafe(format!("create database {name}")))
        .await
        .unwrap();
    conn.close().await.ok();
    let url = match admin.rfind('/') {
        Some(i) => format!("{}/{}", &admin[..i], name),
        None => panic!("bad admin url"),
    };
    let mut c = PgConnection::connect(&url).await.unwrap();
    let root = repo_root();
    let shim = std::fs::read_to_string(root.join("packages/db/local/supabase_shim.sql")).unwrap();
    sqlx::raw_sql(AssertSqlSafe(shim))
        .execute(&mut c)
        .await
        .unwrap();
    let mut files: Vec<_> = std::fs::read_dir(root.join("packages/db/migrations"))
        .unwrap()
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| p.extension().is_some_and(|x| x == "sql"))
        .collect();
    files.sort();
    for f in files {
        let body = std::fs::read_to_string(&f).unwrap();
        sqlx::raw_sql(AssertSqlSafe(body))
            .execute(&mut c)
            .await
            .unwrap_or_else(|e| panic!("migration {} failed: {e}", f.display()));
    }
    let seed = std::fs::read_to_string(
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/seed.sql"),
    )
    .unwrap();
    sqlx::raw_sql(AssertSqlSafe(seed))
        .execute(&mut c)
        .await
        .expect("seed failed");
    c.close().await.ok();
    url
}

fn rand_suffix() -> String {
    let mut b = [0u8; 4];
    getrandom::fill(&mut b).unwrap();
    hex::encode(b)
}

pub async fn pool() -> PgPool {
    let url = database_url().await;
    PgPoolOptions::new()
        .max_connections(5)
        .connect(&url)
        .await
        .unwrap()
}

pub fn config(db_url: &str, extra: &[(&str, &str)]) -> Config {
    let mut m: std::collections::HashMap<String, String> = [
        ("DATABASE_URL", db_url),
        ("SITE_URL", "https://1press.test"),
        ("PUBLIC_URL", "http://mcp.1press.test"),
        ("API_KEY_PEPPER", "test-pepper"),
        ("PULL_FLUSH_MS", "50"),
        ("TRUSTED_IP_HEADER", "x-test-ip"),
    ]
    .iter()
    .map(|(k, v)| (k.to_string(), v.to_string()))
    .collect();
    for (k, v) in extra {
        m.insert(k.to_string(), v.to_string());
    }
    Config::from_lookup(|k| m.get(k).cloned()).unwrap()
}

pub async fn state(extra: &[(&str, &str)]) -> AppState {
    let url = database_url().await;
    let cfg = config(&url, extra);
    AppState::new(cfg, pool().await)
}

/// Serve the router on an ephemeral port; returns the base URL.
pub async fn serve(state: AppState) -> String {
    let app = onepress_mcp::router(state);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        axum::serve(
            listener,
            app.into_make_service_with_connect_info::<std::net::SocketAddr>(),
        )
        .await
        .unwrap();
    });
    format!("http://{addr}")
}

/// Drop test databases left by earlier runs whose process is gone.
async fn drop_stale(conn: &mut PgConnection) {
    let names: Vec<String> =
        sqlx::query_scalar("select datname from pg_database where datname like 'onepress_mcp_t_%'")
            .fetch_all(&mut *conn)
            .await
            .unwrap_or_default();
    for n in names {
        let pid = n
            .trim_start_matches("onepress_mcp_t_")
            .split('_')
            .next()
            .unwrap_or("");
        let alive = std::process::Command::new("kill")
            .args(["-0", pid])
            .stderr(std::process::Stdio::null())
            .status()
            .is_ok_and(|s| s.success());
        if !alive && n.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
            let _ = conn
                .execute(AssertSqlSafe(format!(
                    "drop database if exists {n} with (force)"
                )))
                .await;
        }
    }
}
