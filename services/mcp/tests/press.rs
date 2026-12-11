//! press, get_press and check_taste (P2-10) with a mocked press worker and a mocked checker.

mod common;

use std::time::Duration;

use axum::{Json, Router, routing::post};
use rmcp::{
    ServiceExt,
    model::{CallToolRequestParams, CallToolResult, ClientConfig, Implementation},
    transport::{
        StreamableHttpClientTransport, streamable_http_client::StreamableHttpClientTransportConfig,
    },
};
use serde_json::{Value, json};
use sqlx::PgPool;

type Client = rmcp::service::RunningService<rmcp::RoleClient, ClientConfig>;

/// A client with its own address, so tests in this binary do not share daily press limits.
async fn client(base: &str, ip: &str) -> Client {
    let mut cfg = StreamableHttpClientTransportConfig::with_uri(format!("{base}/mcp"));
    cfg.custom_headers.insert(
        axum::http::HeaderName::from_static("x-test-ip"),
        axum::http::HeaderValue::from_str(ip).unwrap(),
    );
    let mut info = ClientConfig::default();
    info.client_info = Implementation::new("cursor", "1.0.0");
    info.serve(StreamableHttpClientTransport::from_config(cfg))
        .await
        .unwrap()
}

async fn call(c: &Client, name: &'static str, a: Value) -> CallToolResult {
    c.call_tool(CallToolRequestParams::new(name).with_arguments(a.as_object().cloned().unwrap()))
        .await
        .unwrap()
}

fn text(r: &CallToolResult) -> String {
    r.content
        .iter()
        .filter_map(|c| c.as_text().map(|t| t.text.clone()))
        .collect::<Vec<_>>()
        .join("\n")
}

/// Stand-in for apps/workers/src/press: claims queued presses for one URL and finishes them.
fn mock_worker(db: PgPool, url: &'static str) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        loop {
            let _ = sqlx::query(
                "update public.presses set status = 'done', mode = 'rules', score = 62,
                   marks = '[{\"rule\":\"type-scale\",\"severity\":\"medium\",\"title\":\"Too many type sizes\",\"detail\":\"9 sizes\",\"fix\":\"Use 4 sizes\",\"learn\":\"foundations/typography\"}]',
                   tokens = '{\"accent\":\"#5e6ad2\"}', prompt = 'Restyle this page in the Linear taste.',
                   before_url = '/press/media/press/x/before.webp', after_url = '/press/media/press/x/after.webp',
                   finished_at = now()
                 where status = 'queued' and input_url = $1",
            )
            .bind(url)
            .execute(&db)
            .await;
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
    })
}

#[tokio::test]
async fn press_asks_for_confirmation_then_returns_the_result() {
    let st = common::state(&[("PRESS_WAIT_SECS", "10")]).await;
    let db = st.db.clone();
    let pulls = st.pulls.clone();
    let worker = mock_worker(db.clone(), "https://example.com/pricing");
    let base = common::serve(st).await;
    let c = client(&base, "203.0.113.1").await;

    let tools = c.list_all_tools().await.unwrap();
    let press = tools.iter().find(|t| t.name == "press").unwrap();
    let ann = press.annotations.as_ref().unwrap();
    assert_eq!(ann.read_only_hint, Some(false));
    assert_eq!(ann.destructive_hint, Some(false));
    assert!(tools.iter().any(|t| t.name == "check_taste"));
    assert!(tools.iter().any(|t| t.name == "get_press"));

    // First call: nothing happens yet, the model is asked to confirm with the user.
    let before: i64 = sqlx::query_scalar("select count(*) from public.presses")
        .fetch_one(&db)
        .await
        .unwrap();
    let r = call(
        &c,
        "press",
        json!({"url": "example.com/pricing/?utm_source=x", "taste": "linear"}),
    )
    .await;
    assert_ne!(r.is_error, Some(true), "{}", text(&r));
    let sc = r.structured_content.clone().unwrap();
    assert_eq!(sc["needs_confirmation"], true);
    assert_eq!(sc["url"], "https://example.com/pricing");
    assert_eq!(sc["remaining_today"], 3);
    assert!(text(&r).contains("confirm: true"));
    let after: i64 = sqlx::query_scalar("select count(*) from public.presses")
        .fetch_one(&db)
        .await
        .unwrap();
    assert_eq!(before, after);

    // Confirmed: queued, the worker finishes it, the tool returns score, marks, tokens and prompt.
    let r = call(
        &c,
        "press",
        json!({"url": "https://example.com/pricing", "taste": "linear", "confirm": true}),
    )
    .await;
    assert_ne!(r.is_error, Some(true), "{}", text(&r));
    let p = r.structured_content.clone().unwrap();
    assert_eq!(p["done"], true);
    assert_eq!(p["score"], 62);
    assert_eq!(p["taste"], "linear");
    assert_eq!(p["tokens"]["accent"], "#5e6ad2");
    assert!(
        p["prompt"]
            .as_str()
            .unwrap()
            .contains("https://1press.test/r/")
    );
    assert_eq!(
        p["after_image"],
        "https://1press.test/press/media/press/x/after.webp"
    );
    let t = text(&r);
    assert!(
        t.contains("Taste score: 62/100") && t.contains("Too many type sizes"),
        "{t}"
    );
    assert!(t.contains("2 free presses left today"), "{t}");
    let id = p["id"].as_str().unwrap().to_string();
    let hash: String =
        sqlx::query_scalar("select input_hash from public.presses where id = $1::uuid")
            .bind(&id)
            .fetch_one(&db)
            .await
            .unwrap();
    assert_eq!(
        hash,
        onepress_mcp::press::input_hash("https://example.com/pricing")
    );

    // Same URL and taste again: served from cache, free.
    let r = call(
        &c,
        "press",
        json!({"url": "https://example.com/pricing", "taste": "linear", "confirm": true}),
    )
    .await;
    let p2 = r.structured_content.clone().unwrap();
    assert_eq!(p2["mode"], "cache");
    assert_ne!(p2["id"], p["id"]);
    assert!(
        text(&r).contains("2 free presses left today"),
        "{}",
        text(&r)
    );

    let r = call(&c, "get_press", json!({"id": id})).await;
    assert_eq!(r.structured_content.unwrap()["score"], 62);

    pulls.flush().await;
    let n: i64 = sqlx::query_scalar("select count(*) from public.pulls where item_type = 'press' and source = 'mcp' and client = 'cursor'")
        .fetch_one(&db)
        .await
        .unwrap();
    assert_eq!(n, 2);
    worker.abort();
    c.cancel().await.ok();
}

#[tokio::test]
async fn press_refuses_private_urls_unknown_tastes_and_over_the_limit() {
    let st = common::state(&[("PRESS_WAIT_SECS", "0")]).await;
    let base = common::serve(st).await;
    let c = client(&base, "203.0.113.2").await;
    for (url, taste) in [
        ("http://169.254.169.254/latest", "linear"),
        ("http://localhost:3000", "linear"),
        ("https://ok.example.com", "comic-sans"),
    ] {
        let r = call(
            &c,
            "press",
            json!({"url": url, "taste": taste, "confirm": true}),
        )
        .await;
        assert_eq!(r.is_error, Some(true), "{url} {taste}");
    }
    // A design system works as a taste, by slug.
    let r = call(
        &c,
        "press",
        json!({"url": "https://ok.example.com", "taste": "stripe-inspired"}),
    )
    .await;
    assert_eq!(
        r.structured_content.unwrap()["taste"],
        "system:stripe-inspired"
    );

    // No worker: presses stay queued and the tool hands back a link to check later.
    for i in 0..3 {
        let r = call(
            &c,
            "press",
            json!({"url": format!("https://site{i}.example.com"), "confirm": true}),
        )
        .await;
        assert_ne!(r.is_error, Some(true), "{}", text(&r));
        assert!(text(&r).contains("Still pressing"), "{}", text(&r));
    }
    let r = call(
        &c,
        "press",
        json!({"url": "https://site9.example.com", "confirm": true}),
    )
    .await;
    assert_eq!(r.is_error, Some(true));
    assert!(text(&r).contains("free presses"), "{}", text(&r));
    c.cancel().await.ok();
}

#[tokio::test]
async fn check_taste_uses_the_site_checker_when_configured() {
    // Mock of apps/web/app/api/mcp/check.
    let app = Router::new().route(
        "/api/mcp/check",
        post(|headers: axum::http::HeaderMap, Json(b): Json<Value>| async move {
            assert_eq!(headers["authorization"], "Bearer internal-secret");
            assert!(b["code"].as_str().unwrap().contains("button"));
            Json(json!({
                "score": 71,
                "marks": [{"rule": "contrast", "severity": "high", "title": "Low contrast", "detail": "2.1:1", "fix": "Darken the text", "learn": "foundations/color"}],
                "prompt": "Improve the design of this UI.",
                "roast": {"headline": "It whispers.", "lines": ["The gray on gray is shy."], "fixes": ["Darken the text"]},
                "engine": "", "learn_url": "", "credit": ""
            }))
        }),
    );
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let mock = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });

    let st = common::state(&[
        ("INTERNAL_API_URL", mock.as_str()),
        ("INTERNAL_API_TOKEN", "internal-secret"),
    ])
    .await;
    let base = common::serve(st).await;
    let c = client(&base, "203.0.113.3").await;
    let r = call(
        &c,
        "check_taste",
        json!({"code": "<button style=\"color:#999\">Go</button>", "roast": true}),
    )
    .await;
    assert_ne!(r.is_error, Some(true), "{}", text(&r));
    let sc = r.structured_content.clone().unwrap();
    assert_eq!(sc["score"], 71);
    assert_eq!(sc["engine"], "full");
    let t = text(&r);
    assert!(
        t.contains("Taste score: 71/100")
            && t.contains("It whispers.")
            && t.contains("1press.test/standard"),
        "{t}"
    );
    c.cancel().await.ok();
}

#[tokio::test]
async fn check_taste_falls_back_to_basic_rules_and_rest_mirrors_it() {
    let st = common::state(&[]).await;
    let base = common::serve(st).await;
    let c = client(&base, "203.0.113.4").await;
    let r = call(
        &c,
        "check_taste",
        json!({"code": "<h1 class=\"bg-gradient-to-r text-5xl\">🚀 Supercharge</h1>"}),
    )
    .await;
    let sc = r.structured_content.clone().unwrap();
    assert_eq!(sc["engine"], "basic");
    assert!(sc["score"].as_i64().unwrap() < 100);
    let r = call(&c, "check_taste", json!({"code": "  "})).await;
    assert_eq!(r.is_error, Some(true));
    c.cancel().await.ok();

    let http = reqwest::Client::builder()
        .default_headers(
            [(
                axum::http::HeaderName::from_static("x-test-ip"),
                axum::http::HeaderValue::from_static("203.0.113.5"),
            )]
            .into_iter()
            .collect(),
        )
        .build()
        .unwrap();
    let r = http
        .post(format!("{base}/v1/check"))
        .json(&json!({"code": ".a{outline:none}"}))
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 200);
    let b: Value = r.json().await.unwrap();
    assert_eq!(b["marks"][0]["rule"], "focus");

    let r = http
        .post(format!("{base}/v1/press"))
        .json(&json!({"url": "https://rest.example.com", "taste": "things"}))
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 200);
    let b: Value = r.json().await.unwrap();
    assert_eq!(b["status"], "queued");
    let id = b["id"].as_str().unwrap();
    let r = http
        .get(format!("{base}/v1/press/{id}"))
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 200);
    let r = http
        .post(format!("{base}/v1/press"))
        .json(&json!({"url": "http://10.0.0.1"}))
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 400);
}
