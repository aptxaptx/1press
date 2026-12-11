//! MCP over streamable HTTP, driven by the official rmcp client against the real router.

mod common;

use rmcp::{
    ServiceExt,
    model::{CallToolRequestParams, CallToolResult, ClientConfig, Implementation},
    transport::{
        StreamableHttpClientTransport, streamable_http_client::StreamableHttpClientTransportConfig,
    },
};
use serde_json::{Value, json};

const SAM: &str = "4b1098a3-e3ae-589d-9d46-49e126204398";

fn args(v: Value) -> serde_json::Map<String, Value> {
    v.as_object().cloned().unwrap()
}

fn text(r: &CallToolResult) -> String {
    r.content
        .iter()
        .filter_map(|c| c.as_text().map(|t| t.text.clone()))
        .collect::<Vec<_>>()
        .join("\n")
}

async fn client(
    base: &str,
    auth: Option<&str>,
) -> rmcp::service::RunningService<rmcp::RoleClient, ClientConfig> {
    let mut cfg = StreamableHttpClientTransportConfig::with_uri(format!("{base}/mcp"));
    if let Some(a) = auth {
        cfg = cfg.auth_header(a.to_string());
    }
    let transport = StreamableHttpClientTransport::from_config(cfg);
    let mut info = ClientConfig::default();
    info.client_info = Implementation::new("claude-code", "2.0.0");
    info.serve(transport).await.expect("mcp initialize")
}

async fn call(
    c: &rmcp::service::RunningService<rmcp::RoleClient, ClientConfig>,
    name: &'static str,
    a: Value,
) -> CallToolResult {
    c.call_tool(CallToolRequestParams::new(name).with_arguments(args(a)))
        .await
        .unwrap_or_else(|e| panic!("{name} failed: {e}"))
}

#[tokio::test]
async fn lists_every_tool_read_only_with_instructions() {
    let st = common::state(&[]).await;
    let base = common::serve(st).await;
    let c = client(&base, None).await;
    let info = c.peer_info().unwrap();
    assert_eq!(info.server_info.as_ref().unwrap().name, "1press");
    assert!(
        info.instructions
            .as_deref()
            .unwrap_or("")
            .contains("credit")
    );
    let tools = c.list_all_tools().await.unwrap();
    let mut names: Vec<_> = tools.iter().map(|t| t.name.to_string()).collect();
    names.sort();
    for want in [
        "get_my_system",
        "get_pattern",
        "get_principle",
        "get_system",
        "search_patterns",
        "search_screens",
        "search_systems",
    ] {
        assert!(
            names.contains(&want.to_string()),
            "missing {want}: {names:?}"
        );
    }
    for t in &tools {
        let ro = t.annotations.as_ref().and_then(|a| a.read_only_hint);
        if names.iter().any(|n| n == t.name.as_ref()) && !matches!(t.name.as_ref(), "press") {
            assert_eq!(ro, Some(true), "{} should be read-only", t.name);
        }
    }
    c.cancel().await.ok();
}

#[tokio::test]
async fn search_patterns_then_get_pattern_logs_a_pull() {
    let st = common::state(&[]).await;
    let db = st.db.clone();
    let pulls = st.pulls.clone();
    let base = common::serve(st).await;
    let c = client(&base, None).await;

    let r = call(
        &c,
        "search_patterns",
        json!({"query": "dark pricing page with yearly toggle"}),
    )
    .await;
    assert_ne!(r.is_error, Some(true), "{}", text(&r));
    let sc = r.structured_content.clone().unwrap();
    let first = &sc["items"][0];
    let slug = first["slug"].as_str().unwrap().to_string();
    assert_eq!(slug, "linear-dark-pricing-yearly-toggle");
    assert!(first["credit"]["text"].as_str().unwrap().contains("1press"));
    assert!(text(&r).contains(&slug));

    let before: i64 = sqlx::query_scalar(
        "select count(*) from public.pulls where source = 'mcp' and item_type = 'pattern'",
    )
    .fetch_one(&db)
    .await
    .unwrap();
    let r = call(&c, "get_pattern", json!({"id": slug, "tool": "cursor"})).await;
    assert_ne!(r.is_error, Some(true), "{}", text(&r));
    let p = r.structured_content.clone().unwrap();
    assert!(
        p["prompt"]
            .as_str()
            .unwrap()
            .contains("https://1press.test/p/")
    );
    assert!(
        p["url"]
            .as_str()
            .unwrap()
            .ends_with("/p/linear-dark-pricing-yearly-toggle")
    );
    assert!(!p["why"].as_array().unwrap().is_empty());
    assert!(text(&r).contains("## Why it works"));

    pulls.flush().await;
    let (n, client_name): (i64, Option<String>) = sqlx::query_as(
        "select count(*), max(client) from public.pulls where source = 'mcp' and item_type = 'pattern'",
    )
    .fetch_one(&db)
    .await
    .unwrap();
    assert_eq!(n, before + 1);
    assert_eq!(client_name.as_deref(), Some("claude-code"));
    c.cancel().await.ok();
}

#[tokio::test]
async fn screens_systems_and_principles() {
    let st = common::state(&[]).await;
    let base = common::serve(st).await;
    let c = client(&base, None).await;

    let r = call(
        &c,
        "search_screens",
        json!({"query": "onboarding", "limit": 3}),
    )
    .await;
    assert_ne!(r.is_error, Some(true), "{}", text(&r));
    let items = r.structured_content.unwrap()["items"]
        .as_array()
        .unwrap()
        .clone();
    assert!(!items.is_empty() && items.len() <= 3);

    let r = call(&c, "search_systems", json!({"query": "linear"})).await;
    let sc = r.structured_content.unwrap();
    assert_eq!(sc["items"][0]["slug"], "linear-inspired");
    assert!(
        sc["items"]
            .as_array()
            .unwrap()
            .iter()
            .all(|s| s["slug"] != "sam-brand")
    );

    for (fmt, needle) in [
        ("css", ":root"),
        ("tailwind", "theme"),
        ("claude-md", "1press"),
    ] {
        let r = call(
            &c,
            "get_system",
            json!({"id": "linear-inspired", "format": fmt}),
        )
        .await;
        assert_ne!(r.is_error, Some(true), "{}", text(&r));
        let s = r.structured_content.unwrap();
        assert_eq!(s["format"], fmt);
        let content = s["content"].as_str().unwrap();
        assert!(content.contains(needle), "{fmt}: {content}");
        assert!(
            content.contains("https://1press.test/s/linear-inspired"),
            "{fmt} lacks credit"
        );
    }

    // Private systems are invisible to anonymous callers.
    let r = call(&c, "get_system", json!({"id": "sam-brand"})).await;
    assert_eq!(r.is_error, Some(true));

    let r = call(&c, "get_principle", json!({"slug": "visual-hierarchy"})).await;
    assert_ne!(r.is_error, Some(true), "{}", text(&r));
    let p = r.structured_content.unwrap();
    assert_eq!(p["slug"], "visual-hierarchy");
    assert!(
        p["url"]
            .as_str()
            .unwrap()
            .ends_with("/learn/foundations/visual-hierarchy")
    );

    let r = call(&c, "get_pattern", json!({"id": "does-not-exist"})).await;
    assert_eq!(r.is_error, Some(true));
    assert!(text(&r).contains("Search first"));

    let r = call(&c, "get_my_system", json!({})).await;
    assert_eq!(r.is_error, Some(true));
    assert!(text(&r).contains("signed-in"));
    c.cancel().await.ok();
}

#[tokio::test]
async fn api_key_unlocks_my_system_and_attributes_pulls() {
    let st = common::state(&[]).await;
    let db = st.db.clone();
    let pulls = st.pulls.clone();
    let (full, prefix, hash) = onepress_mcp::auth::new_api_key("test-pepper");
    sqlx::query("insert into public.api_keys (user_id, name, prefix, secret_hash) values ($1::uuid, 'test', $2, $3)")
        .bind(SAM)
        .bind(&prefix)
        .bind(&hash)
        .execute(&db)
        .await
        .unwrap();
    let base = common::serve(st).await;
    let c = client(&base, Some(&full)).await;
    let r = call(&c, "get_my_system", json!({"format": "json"})).await;
    assert_ne!(r.is_error, Some(true), "{}", text(&r));
    let s = r.structured_content.unwrap();
    assert_eq!(s["slug"], "sam-brand");
    pulls.flush().await;
    let n: i64 = sqlx::query_scalar(
        "select count(*) from public.pulls where user_id = $1::uuid and source = 'mcp' and item_type = 'system'",
    )
    .bind(SAM)
    .fetch_one(&db)
    .await
    .unwrap();
    assert!(n >= 1);
    c.cancel().await.ok();
}

#[tokio::test]
async fn bad_api_key_is_refused_not_anonymous() {
    let st = common::state(&[]).await;
    let base = common::serve(st).await;
    let cfg = StreamableHttpClientTransportConfig::with_uri(format!("{base}/mcp"))
        .auth_header("1p_abcdefgh_notarealsecretvalue00".to_string());
    let err = match ClientConfig::default()
        .serve(StreamableHttpClientTransport::from_config(cfg))
        .await
    {
        Ok(_) => panic!("initialize must fail with a bad key"),
        Err(e) => e,
    };
    let msg = format!("{err:?}");
    assert!(
        msg.contains("AuthRequired") && msg.contains("invalid_token"),
        "{msg}"
    );
}

#[tokio::test]
async fn anonymous_rate_limit_applies_to_tools() {
    let st = common::state(&[("RATE_ANON_PER_MIN", "2")]).await;
    let base = common::serve(st).await;
    let c = client(&base, None).await;
    for _ in 0..2 {
        let r = call(&c, "search_screens", json!({"query": "pricing"})).await;
        assert_ne!(r.is_error, Some(true), "{}", text(&r));
    }
    let r = call(&c, "search_screens", json!({"query": "pricing"})).await;
    assert_eq!(r.is_error, Some(true));
    assert!(text(&r).contains("Rate limited"));
    c.cancel().await.ok();
}

#[tokio::test]
async fn card_widget_for_chatgpt_and_mcp_apps_hosts() {
    let st = common::state(&[]).await;
    let base = common::serve(st).await;
    let c = client(&base, None).await;
    let tools = c.list_all_tools().await.unwrap();
    for name in ["search_screens", "search_patterns", "get_pattern"] {
        let t = tools.iter().find(|t| t.name == name).unwrap();
        let meta = serde_json::to_value(t.meta.as_ref().unwrap()).unwrap();
        assert_eq!(
            meta["ui"]["resourceUri"], "ui://1press/cards-v1.html",
            "{name}"
        );
        assert_eq!(meta["openai/outputTemplate"], "ui://1press/cards-v1.html");
    }
    let listed = c.list_all_resources().await.unwrap();
    assert_eq!(listed[0].uri, "ui://1press/cards-v1.html");
    let r = c
        .read_resource(rmcp::model::ReadResourceRequestParams::new(
            "ui://1press/cards-v1.html",
        ))
        .await
        .unwrap();
    let v = serde_json::to_value(&r).unwrap();
    assert_eq!(v["contents"][0]["mimeType"], "text/html;profile=mcp-app");
    assert!(
        v["contents"][0]["text"]
            .as_str()
            .unwrap()
            .contains("Copy prompt")
    );
    assert_eq!(
        v["contents"][0]["_meta"]["ui"]["csp"]["resourceDomains"][0],
        "https://1press.test"
    );
    c.cancel().await.ok();
}
