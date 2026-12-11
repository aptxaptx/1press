//! REST mirror under /v1: keys, rate limits, attribution, OpenAPI and latency targets.

mod common;

use std::time::{Duration, Instant};

use serde_json::Value;

const SAM: &str = "4b1098a3-e3ae-589d-9d46-49e126204398";

async fn add_key(db: &sqlx::PgPool, user: &str) -> String {
    let (full, prefix, hash) = onepress_mcp::auth::new_api_key("test-pepper");
    sqlx::query(
        "insert into public.api_keys (user_id, name, prefix, secret_hash) values ($1::uuid, 'test', $2, $3)",
    )
    .bind(user)
    .bind(&prefix)
    .bind(&hash)
    .execute(db)
    .await
    .unwrap();
    full
}

#[tokio::test]
async fn anonymous_calls_beyond_the_limit_get_429_with_retry_after() {
    let st = common::state(&[("RATE_ANON_PER_MIN", "3"), ("RATE_KEYED_PER_MIN", "50")]).await;
    let key = add_key(&st.db, SAM).await;
    let base = common::serve(st).await;
    let http = reqwest::Client::new();
    for _ in 0..3 {
        let r = http
            .get(format!("{base}/v1/search?q=pricing"))
            .send()
            .await
            .unwrap();
        assert_eq!(r.status(), 200);
    }
    let r = http
        .get(format!("{base}/v1/search?q=pricing"))
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 429);
    let retry: u64 = r.headers()["retry-after"]
        .to_str()
        .unwrap()
        .parse()
        .unwrap();
    assert!(retry >= 1);
    let body: Value = r.json().await.unwrap();
    assert_eq!(body["error"]["code"], "rate_limited");

    // Same address with a key: its own, higher bucket.
    for _ in 0..10 {
        let r = http
            .get(format!("{base}/v1/search?q=pricing"))
            .bearer_auth(&key)
            .send()
            .await
            .unwrap();
        assert_eq!(r.status(), 200);
    }
    // The health check is never limited.
    assert_eq!(
        http.get(format!("{base}/health"))
            .send()
            .await
            .unwrap()
            .status(),
        200
    );
}

#[tokio::test]
async fn keyed_calls_are_attributed_and_bad_keys_refused() {
    let st = common::state(&[]).await;
    let db = st.db.clone();
    let pulls = st.pulls.clone();
    let key = add_key(&db, SAM).await;
    let base = common::serve(st).await;
    let http = reqwest::Client::new();

    let r = http
        .get(format!(
            "{base}/v1/patterns/stripe-hosted-checkout?tool=cursor"
        ))
        .bearer_auth(&key)
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 200);
    let p: Value = r.json().await.unwrap();
    assert_eq!(p["slug"], "stripe-hosted-checkout");
    assert!(p["credit"]["text"].as_str().unwrap().contains("1press"));
    pulls.flush().await;
    let n: i64 = sqlx::query_scalar(
        "select count(*) from public.pulls where user_id = $1::uuid and source = 'api' and item_type = 'pattern' and visitor_hash is null",
    )
    .bind(SAM)
    .fetch_one(&db)
    .await
    .unwrap();
    assert_eq!(n, 1);
    let used: Option<chrono::DateTime<chrono::Utc>> = {
        tokio::time::sleep(Duration::from_millis(100)).await;
        sqlx::query_scalar("select max(last_used_at) from public.api_keys where user_id = $1::uuid")
            .bind(SAM)
            .fetch_one(&db)
            .await
            .unwrap()
    };
    assert!(used.is_some());

    // Wrong secret with a real prefix, malformed key and unknown token: all 401, never anonymous.
    let wrong = format!("{}xxxxxxxxxxxxxxxxxxxxxxxx", &key[..12]);
    for bad in [wrong.as_str(), "1p_nope", "some-oauth-token"] {
        let r = http
            .get(format!("{base}/v1/search?q=x"))
            .bearer_auth(bad)
            .send()
            .await
            .unwrap();
        assert_eq!(r.status(), 401, "{bad}");
        assert!(r.headers().contains_key("www-authenticate"));
    }
    // Same key in the x-api-key header works too.
    let r = http
        .get(format!("{base}/v1/me/system?format=css"))
        .header("x-api-key", &key)
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 200);
    let s: Value = r.json().await.unwrap();
    assert_eq!(s["slug"], "sam-brand");
    assert!(s["content"].as_str().unwrap().contains(":root"));
}

#[tokio::test]
async fn systems_principles_and_errors() {
    let st = common::state(&[]).await;
    let base = common::serve(st).await;
    let http = reqwest::Client::new();
    let get = |p: &str| http.get(format!("{base}{p}")).send();

    let r: Value = get("/v1/systems?q=stripe")
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(r["items"][0]["slug"], "stripe-inspired");
    let r = get("/v1/systems/stripe-inspired?format=tailwind")
        .await
        .unwrap();
    assert_eq!(r.status(), 200);
    let s: Value = r.json().await.unwrap();
    assert_eq!(s["format"], "tailwind");
    assert_eq!(
        get("/v1/systems/stripe-inspired?format=sketch")
            .await
            .unwrap()
            .status(),
        400
    );
    assert_eq!(get("/v1/systems/sam-brand").await.unwrap().status(), 404);
    assert_eq!(get("/v1/me/system").await.unwrap().status(), 401);
    let r = get("/v1/principles/spacing").await.unwrap();
    assert_eq!(r.status(), 200);
    assert_eq!(get("/v1/principles/nope").await.unwrap().status(), 404);
    assert_eq!(get("/v1/patterns/nope").await.unwrap().status(), 404);
}

#[tokio::test]
async fn openapi_document_lists_every_endpoint() {
    let st = common::state(&[]).await;
    let base = common::serve(st).await;
    let doc: Value = reqwest::get(format!("{base}/v1/openapi.json"))
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert!(doc["openapi"].as_str().unwrap().starts_with("3."));
    for p in [
        "/v1/search",
        "/v1/patterns",
        "/v1/patterns/{id}",
        "/v1/systems",
        "/v1/systems/{id}",
        "/v1/me/system",
        "/v1/principles/{slug}",
    ] {
        assert!(doc["paths"].get(p).is_some(), "missing {p}");
    }
    assert!(doc["components"]["securitySchemes"]["bearer"].is_object());
}

fn p95(mut v: Vec<Duration>) -> Duration {
    v.sort();
    v[(v.len() * 95 / 100).min(v.len() - 1)]
}

/// Section 22 targets: p95 under 50 ms for get_pattern and under 150 ms for search, measured
/// end to end over HTTP on the local seed (debug build, so production has headroom).
#[tokio::test]
async fn latency_targets() {
    let st = common::state(&[("RATE_ANON_PER_MIN", "100000")]).await;
    let base = common::serve(st).await;
    let http = reqwest::Client::new();
    let queries = [
        "dark pricing page with yearly toggle",
        "onboarding with progress bar",
        "fintech dashboard like Mercury",
        "settings",
        "checkout",
    ];
    // Warm up connections and the app-name cache.
    http.get(format!("{base}/v1/search?q=warm"))
        .send()
        .await
        .unwrap();
    let mut pattern = Vec::new();
    let mut search = Vec::new();
    for i in 0..100 {
        let t = Instant::now();
        let r = http
            .get(format!(
                "{base}/v1/patterns/linear-dark-pricing-yearly-toggle"
            ))
            .send()
            .await
            .unwrap();
        assert_eq!(r.status(), 200);
        r.bytes().await.unwrap();
        pattern.push(t.elapsed());
        // Uncached searches: a unique offset-free query each time.
        let q = format!("{} {}", queries[i % queries.len()], i);
        let t = Instant::now();
        let r = http
            .get(format!("{base}/v1/search"))
            .query(&[("q", q.as_str())])
            .send()
            .await
            .unwrap();
        assert_eq!(r.status(), 200);
        r.bytes().await.unwrap();
        search.push(t.elapsed());
    }
    let (pp, sp) = (p95(pattern), p95(search));
    eprintln!("p95 get_pattern {pp:?}, search (uncached) {sp:?}");
    assert!(pp < Duration::from_millis(50), "get_pattern p95 {pp:?}");
    assert!(sp < Duration::from_millis(150), "search p95 {sp:?}");
}
