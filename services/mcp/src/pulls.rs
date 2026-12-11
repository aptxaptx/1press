//! Pull logging: every MCP and API call that hands out an item is a pull credited to its creator.
//! Pulls are buffered in memory and written in one insert every few seconds (section 22).

use std::time::Duration;

use sqlx::PgPool;
use tokio::sync::{mpsc, oneshot};
use uuid::Uuid;

#[derive(Debug, Clone, PartialEq)]
pub struct Pull {
    pub item_type: &'static str,
    pub item_id: Option<Uuid>,
    pub version_id: Option<Uuid>,
    pub creator_id: Option<Uuid>,
    pub user_id: Option<Uuid>,
    pub visitor_hash: Option<String>,
    /// copy, mcp, api, export or ai_app.
    pub source: &'static str,
    /// claude, chatgpt, cursor, ... when known.
    pub client: Option<String>,
}

enum Msg {
    Pull(Pull),
    Flush(oneshot::Sender<usize>),
}

#[derive(Clone)]
pub struct PullLogger {
    tx: mpsc::Sender<Msg>,
}

const BUFFER: usize = 10_000;

impl PullLogger {
    /// Start the background writer. Must be called inside a tokio runtime.
    pub fn spawn(db: PgPool, every: Duration) -> Self {
        let (tx, rx) = mpsc::channel(BUFFER);
        tokio::spawn(run(db, every, rx));
        Self { tx }
    }

    /// Queue a pull. Never blocks a request: when the buffer is full the pull is dropped and logged.
    pub fn log(&self, pull: Pull) {
        if self.tx.try_send(Msg::Pull(pull)).is_err() {
            tracing::warn!("pull buffer full or closed; dropping a pull");
        }
    }

    /// Write everything buffered now. Returns rows written. Used on shutdown and in tests.
    pub async fn flush(&self) -> usize {
        let (tx, rx) = oneshot::channel();
        if self.tx.send(Msg::Flush(tx)).await.is_err() {
            return 0;
        }
        rx.await.unwrap_or(0)
    }
}

async fn run(db: PgPool, every: Duration, mut rx: mpsc::Receiver<Msg>) {
    let mut buf: Vec<Pull> = Vec::new();
    let mut tick = tokio::time::interval(every.max(Duration::from_millis(10)));
    tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    loop {
        tokio::select! {
            msg = rx.recv() => match msg {
                Some(Msg::Pull(p)) => {
                    buf.push(p);
                    if buf.len() >= 1_000 {
                        write(&db, &mut buf).await;
                    }
                }
                Some(Msg::Flush(done)) => {
                    let n = write(&db, &mut buf).await;
                    let _ = done.send(n);
                }
                None => {
                    write(&db, &mut buf).await;
                    return;
                }
            },
            _ = tick.tick() => {
                if !buf.is_empty() {
                    write(&db, &mut buf).await;
                }
            }
        }
    }
}

/// One multi-row insert through unnest. On failure the batch is kept for the next try (bounded).
async fn write(db: &PgPool, buf: &mut Vec<Pull>) -> usize {
    if buf.is_empty() {
        return 0;
    }
    let n = buf.len();
    let item_type: Vec<&str> = buf.iter().map(|p| p.item_type).collect();
    let item_id: Vec<Option<Uuid>> = buf.iter().map(|p| p.item_id).collect();
    let version_id: Vec<Option<Uuid>> = buf.iter().map(|p| p.version_id).collect();
    let creator_id: Vec<Option<Uuid>> = buf.iter().map(|p| p.creator_id).collect();
    let user_id: Vec<Option<Uuid>> = buf.iter().map(|p| p.user_id).collect();
    let visitor: Vec<Option<String>> = buf.iter().map(|p| p.visitor_hash.clone()).collect();
    let source: Vec<&str> = buf.iter().map(|p| p.source).collect();
    let client: Vec<Option<String>> = buf.iter().map(|p| p.client.clone()).collect();
    let res = sqlx::query(
        "insert into public.pulls (item_type, item_id, version_id, creator_id, user_id, visitor_hash, source, client)
         select * from unnest($1::text[], $2::uuid[], $3::uuid[], $4::uuid[], $5::uuid[], $6::text[], $7::text[], $8::text[])",
    )
    .bind(&item_type)
    .bind(&item_id)
    .bind(&version_id)
    .bind(&creator_id)
    .bind(&user_id)
    .bind(&visitor)
    .bind(&source)
    .bind(&client)
    .execute(db)
    .await;
    match res {
        Ok(_) => {
            buf.clear();
            n
        }
        Err(e) => {
            tracing::error!(error = %e, pulls = n, "could not write pulls; will retry");
            if buf.len() > BUFFER {
                let drop = buf.len() - BUFFER;
                buf.drain(..drop);
            }
            0
        }
    }
}

/// Normalize a client name or user agent to a short client id for analytics.
pub fn client_id(raw: &str) -> Option<String> {
    let s = raw.to_ascii_lowercase();
    const KNOWN: &[(&str, &str)] = &[
        ("claude-code", "claude-code"),
        ("claude code", "claude-code"),
        ("claude", "claude"),
        ("anthropic", "claude"),
        ("openai", "chatgpt"),
        ("chatgpt", "chatgpt"),
        ("cursor", "cursor"),
        ("windsurf", "windsurf"),
        ("codeium", "windsurf"),
        ("visual studio code", "vscode"),
        ("vscode", "vscode"),
        ("copilot", "vscode"),
        ("zed", "zed"),
        ("gemini", "gemini"),
        ("lovable", "lovable"),
        ("v0", "v0"),
        ("bolt", "bolt"),
        ("replit", "replit"),
        ("1press-cli", "cli"),
        ("1press-extension", "extension"),
        ("mcp-inspector", "inspector"),
    ];
    if s.trim().is_empty() {
        return None;
    }
    for (needle, id) in KNOWN {
        if s.contains(needle) {
            return Some((*id).to_string());
        }
    }
    let short: String = s
        .split(|c: char| c == '/' || c.is_whitespace())
        .next()
        .unwrap_or("")
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_' || *c == '.')
        .take(40)
        .collect();
    (!short.is_empty()).then_some(short)
}

#[cfg(test)]
mod tests {
    use super::client_id;

    #[test]
    fn known_clients() {
        assert_eq!(
            client_id("claude-code/2.1.0").as_deref(),
            Some("claude-code")
        );
        assert_eq!(client_id("Claude Desktop").as_deref(), Some("claude"));
        assert_eq!(client_id("openai-mcp/1.0").as_deref(), Some("chatgpt"));
        assert_eq!(client_id("Cursor/1.2").as_deref(), Some("cursor"));
        assert_eq!(client_id("Visual Studio Code").as_deref(), Some("vscode"));
        assert_eq!(client_id("node-fetch/3 (x)").as_deref(), Some("node-fetch"));
        assert_eq!(client_id("   "), None);
    }
}
