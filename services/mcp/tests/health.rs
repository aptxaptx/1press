mod common;

#[tokio::test]
async fn health_reports_database_ok() {
    let base = common::serve(common::state(&[]).await).await;
    let res = reqwest::get(format!("{base}/health")).await.unwrap();
    assert_eq!(res.status(), 200);
    let body: serde_json::Value = res.json().await.unwrap();
    assert_eq!(body["status"], "ok");
    assert_eq!(body["database"], "ok");
}

#[tokio::test]
async fn health_degrades_when_database_is_down() {
    let cfg = common::config("postgres://postgres@127.0.0.1:1/none", &[]);
    let db = onepress_mcp::state::connect_lazy(&cfg).unwrap();
    let base = common::serve(onepress_mcp::AppState::new(cfg, db)).await;
    let res = reqwest::get(format!("{base}/health")).await.unwrap();
    assert_eq!(res.status(), 503);
    let body: serde_json::Value = res.json().await.unwrap();
    assert_eq!(body["database"], "unreachable");
}
