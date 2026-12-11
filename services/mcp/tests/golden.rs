//! Golden search set (P1-21): precision at 10 and zero-result rate over the seed library.
//! Run: cargo test --test golden -- --nocapture   (or `pnpm search:eval` from the repo root)

mod common;

use std::collections::HashMap;

use onepress_mcp::{
    models::ScreenHit,
    search::{SearchRequest, Sort},
};
use serde::Deserialize;

#[derive(Deserialize)]
struct Golden {
    k: usize,
    thresholds: Thresholds,
    queries: Vec<GoldenQuery>,
}

#[derive(Deserialize)]
struct Thresholds {
    precision_at_10: f64,
    zero_result_rate: f64,
}

#[derive(Deserialize)]
struct GoldenQuery {
    q: String,
    relevant: HashMap<String, Vec<String>>,
}

fn any_of(want: &[String], have: &[String]) -> bool {
    want.iter().any(|w| have.contains(w))
}

fn is_relevant(rel: &HashMap<String, Vec<String>>, h: &ScreenHit) -> bool {
    rel.iter().all(|(k, want)| match k.as_str() {
        "screen_type" => h.screen_type.as_ref().is_some_and(|t| want.contains(t)),
        "theme" => want.contains(&h.theme),
        "platform" => want.contains(&h.platform),
        "app" => want.contains(&h.app.slug),
        "category" => h.app.category.as_ref().is_some_and(|c| want.contains(c)),
        "ui_elements" => any_of(want, &h.ui_elements),
        "styles" => any_of(want, &h.styles),
        other => panic!("unknown judgment key {other}"),
    })
}

#[tokio::test]
async fn golden_set_meets_thresholds() {
    let golden: Golden = serde_json::from_str(include_str!("../golden/queries.json")).unwrap();
    assert!(
        golden.queries.len() >= 200,
        "golden set has {} queries",
        golden.queries.len()
    );
    let st = common::state(&[]).await;
    let site = "https://1press.test";

    // The whole corpus, to know how many relevant items exist per query.
    let mut corpus = Vec::new();
    let mut offset = 0;
    loop {
        let r = SearchRequest {
            sort: Sort::New,
            limit: Some(60),
            offset: Some(offset),
            ..Default::default()
        };
        let page = st.search.search_screens(&st.db, site, &r).await.unwrap();
        corpus.extend(page.items.iter().cloned());
        match page.next_offset {
            Some(n) => offset = n,
            None => break,
        }
    }

    let k = golden.k;
    let mut sum_p = 0.0;
    let mut zero = 0usize;
    let mut judged = 0usize;
    let mut worst: Vec<(f64, String, usize)> = Vec::new();
    for gq in &golden.queries {
        let total_rel = corpus
            .iter()
            .filter(|h| is_relevant(&gq.relevant, h))
            .count();
        assert!(
            total_rel > 0,
            "query {:?} has no relevant item in the corpus; fix the judgment",
            gq.q
        );
        let r = SearchRequest {
            q: gq.q.clone(),
            limit: Some(k as u32),
            ..Default::default()
        };
        let page = st.search.search_screens(&st.db, site, &r).await.unwrap();
        if page.items.is_empty() {
            zero += 1;
        }
        let hits = page
            .items
            .iter()
            .take(k)
            .filter(|h| is_relevant(&gq.relevant, h))
            .count();
        // Normalized P@k: a query with only 3 relevant items in the library can still score 1.0.
        let p = hits as f64 / k.min(total_rel) as f64;
        sum_p += p;
        judged += 1;
        worst.push((p, gq.q.clone(), page.items.len()));
    }
    let p_at_k = sum_p / judged as f64;
    let zero_rate = zero as f64 / judged as f64;
    worst.sort_by(|a, b| a.0.total_cmp(&b.0));
    eprintln!(
        "\ngolden set: {judged} queries, P@{k} = {p_at_k:.3}, zero-result rate = {zero_rate:.3}"
    );
    eprintln!("weakest queries:");
    for (p, q, n) in worst.iter().take(12) {
        eprintln!("  {p:.2}  {q:?} ({n} results)");
    }
    let report = serde_json::json!({
        "queries": judged, "precision_at_10": p_at_k, "zero_result_rate": zero_rate,
        "weakest": worst.iter().take(20).map(|(p, q, _)| serde_json::json!({"q": q, "p": p})).collect::<Vec<_>>(),
    });
    let out =
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("target/golden-report.json");
    let _ = std::fs::write(out, serde_json::to_string_pretty(&report).unwrap());
    assert!(
        p_at_k >= golden.thresholds.precision_at_10,
        "P@10 {p_at_k:.3} below threshold"
    );
    assert!(
        zero_rate <= golden.thresholds.zero_result_rate,
        "zero-result rate {zero_rate:.3} above threshold"
    );
}
