mod common;

use onepress_mcp::search::{Filters, SearchRequest, Sort};

fn req(q: &str) -> SearchRequest {
    SearchRequest {
        q: q.into(),
        ..Default::default()
    }
}

fn with(q: &str, f: Filters) -> SearchRequest {
    SearchRequest {
        q: q.into(),
        filters: f,
        ..Default::default()
    }
}

#[tokio::test]
async fn plain_language_query_ranks_the_right_screen_first() {
    let st = common::state(&[]).await;
    let page = st
        .search
        .search_screens(
            &st.db,
            "https://1press.test",
            &req("dark pricing page with yearly toggle"),
        )
        .await
        .unwrap();
    let top = &page.items[0];
    assert_eq!(top.app.slug, "linear");
    assert_eq!(top.screen_type.as_deref(), Some("pricing-page"));
    assert!(
        page.understood
            .screen_types
            .contains(&"pricing-page".to_string())
    );
    assert_eq!(page.understood.theme.as_deref(), Some("dark"));
    // Every hit carries credit and a link back.
    for h in &page.items {
        assert!(h.credit.source.starts_with("https://1press.test/screens/"));
        assert!(!h.credit.name.is_empty());
        assert!(h.thumbnail_url.starts_with("https://1press.test/media/"));
    }
}

#[tokio::test]
async fn hidden_screens_never_appear() {
    let st = common::state(&[]).await;
    let page = st
        .search
        .search_screens(
            &st.db,
            "https://1press.test",
            &with("hidden draft pricing", Filters::default()),
        )
        .await
        .unwrap();
    assert!(
        page.items
            .iter()
            .all(|h| h.title.as_deref() != Some("Hidden draft pricing"))
    );
}

#[tokio::test]
async fn search_as_you_type_prefix() {
    let st = common::state(&[]).await;
    let page = st
        .search
        .search_screens(&st.db, "https://1press.test", &req("pric"))
        .await
        .unwrap();
    assert!(!page.items.is_empty());
    assert_eq!(page.items[0].screen_type.as_deref(), Some("pricing-page"));
}

#[tokio::test]
async fn app_and_category_query() {
    let st = common::state(&[]).await;
    let page = st
        .search
        .search_screens(
            &st.db,
            "https://1press.test",
            &req("fintech dashboard like Mercury"),
        )
        .await
        .unwrap();
    assert_eq!(page.items[0].app.slug, "mercury");
    assert_eq!(page.items[0].screen_type.as_deref(), Some("dashboard"));
}

#[tokio::test]
async fn filters_return_only_matching_items() {
    let st = common::state(&[]).await;
    let site = "https://1press.test";
    #[allow(clippy::type_complexity)]
    let cases: Vec<(
        Filters,
        Box<dyn Fn(&onepress_mcp::models::ScreenHit) -> bool>,
    )> = vec![
        (
            Filters {
                platform: Some("ios".into()),
                ..Default::default()
            },
            Box::new(|h| h.platform == "ios"),
        ),
        (
            Filters {
                screen_type: Some("onboarding".into()),
                ..Default::default()
            },
            Box::new(|h| h.screen_type.as_deref() == Some("onboarding")),
        ),
        (
            Filters {
                ui_element: Some("toggle".into()),
                ..Default::default()
            },
            Box::new(|h| h.ui_elements.contains(&"toggle".to_string())),
        ),
        (
            Filters {
                app: Some("stripe".into()),
                ..Default::default()
            },
            Box::new(|h| h.app.slug == "stripe"),
        ),
        (
            Filters {
                theme: Some("dark".into()),
                ..Default::default()
            },
            Box::new(|h| h.theme == "dark"),
        ),
        (
            Filters {
                category: Some("fintech".into()),
                ..Default::default()
            },
            Box::new(|h| ["stripe", "mercury", "revolut"].contains(&h.app.slug.as_str())),
        ),
        (
            Filters {
                color: Some("#58CC02".into()),
                ..Default::default()
            },
            Box::new(|h| h.app.slug == "duolingo"),
        ),
        (
            Filters {
                flow_type: Some("checkout".into()),
                ..Default::default()
            },
            Box::new(|h| h.app.slug == "stripe"),
        ),
        (
            Filters {
                creator: Some("mira".into()),
                ..Default::default()
            },
            Box::new(|h| ["things", "claude"].contains(&h.app.slug.as_str())),
        ),
        (
            Filters {
                style: Some("playful".into()),
                ..Default::default()
            },
            Box::new(|_| true),
        ),
        (
            Filters {
                captured_after: Some("2030-01-01".into()),
                ..Default::default()
            },
            Box::new(|_| false),
        ),
    ];
    for (f, ok) in cases {
        for q in ["", "pricing", "onboarding with progress bar"] {
            let page = st
                .search
                .search_screens(&st.db, site, &with(q, f.clone()))
                .await
                .unwrap();
            for h in &page.items {
                assert!(
                    ok(h),
                    "filter {f:?} with q={q:?} returned {:?} {:?}",
                    h.app.slug,
                    h.title
                );
            }
        }
        let page = st
            .search
            .search_screens(&st.db, site, &with("", f.clone()))
            .await
            .unwrap();
        if f.captured_after.is_none() {
            assert!(!page.items.is_empty(), "filter {f:?} returned nothing");
        }
    }
}

#[tokio::test]
async fn combined_filters_and_pagination() {
    let st = common::state(&[]).await;
    let site = "https://1press.test";
    let f = Filters {
        platform: Some("web".into()),
        theme: Some("dark".into()),
        ..Default::default()
    };
    let mut r = with("", f);
    r.limit = Some(5);
    let p1 = st.search.search_screens(&st.db, site, &r).await.unwrap();
    assert_eq!(p1.items.len(), 5);
    assert_eq!(p1.next_offset, Some(5));
    r.offset = Some(5);
    let p2 = st.search.search_screens(&st.db, site, &r).await.unwrap();
    assert!(
        p2.items
            .iter()
            .all(|h| !p1.items.iter().any(|x| x.id == h.id))
    );
    assert!(
        p2.items
            .iter()
            .all(|h| h.platform == "web" && h.theme == "dark")
    );
}

#[tokio::test]
async fn browse_sorts() {
    let st = common::state(&[]).await;
    let site = "https://1press.test";
    let page = st
        .search
        .search_screens(&st.db, site, &req(""))
        .await
        .unwrap();
    let scores: Vec<i32> = page.items.iter().map(|h| h.taste_score.unwrap()).collect();
    assert!(
        scores.windows(2).all(|w| w[0] >= w[1]),
        "browse sorts by taste score"
    );
    let mut r = req("");
    r.sort = Sort::New;
    assert!(
        !st.search
            .search_screens(&st.db, site, &r)
            .await
            .unwrap()
            .items
            .is_empty()
    );
    r.sort = Sort::Trending;
    assert!(
        !st.search
            .search_screens(&st.db, site, &r)
            .await
            .unwrap()
            .items
            .is_empty()
    );
}

#[tokio::test]
async fn pattern_search_and_credit() {
    let st = common::state(&[]).await;
    let site = "https://1press.test";
    let page = st
        .search
        .search_patterns(&st.db, site, &req("onboarding with progress bar"))
        .await
        .unwrap();
    assert_eq!(page.items[0].slug, "duolingo-onboarding-progress");
    assert!(!page.items[0].why_summary.is_empty());
    assert!(page.items.iter().all(|p| p.slug != "draft-pattern"));
    let page = st
        .search
        .search_patterns(
            &st.db,
            site,
            &with(
                "",
                Filters {
                    creator: Some("mira".into()),
                    ..Default::default()
                },
            ),
        )
        .await
        .unwrap();
    assert!(!page.items.is_empty());
    for p in &page.items {
        assert!(p.credit.text.contains("@mira"));
        assert_eq!(p.credit.url, "https://1press.test/@mira");
    }
}

#[tokio::test]
async fn cache_serves_repeat_queries() {
    let st = common::state(&[]).await;
    let site = "https://1press.test";
    let a = st
        .search
        .search_screens(&st.db, site, &req("settings sidebar"))
        .await
        .unwrap();
    let b = st
        .search
        .search_screens(&st.db, site, &req("settings sidebar"))
        .await
        .unwrap();
    assert!(!a.cached);
    assert!(b.cached);
    assert_eq!(a.items.len(), b.items.len());
}

#[tokio::test]
async fn rest_search_has_server_timing_and_rejects_bad_filters() {
    let st = common::state(&[]).await;
    let base = common::serve(st).await;
    let res = reqwest::get(format!("{base}/v1/search?q=pricing&platform=web"))
        .await
        .unwrap();
    assert_eq!(res.status(), 200);
    assert!(
        res.headers()
            .get("server-timing")
            .unwrap()
            .to_str()
            .unwrap()
            .starts_with("search;dur=")
    );
    let body: serde_json::Value = res.json().await.unwrap();
    assert!(
        body["items"]
            .as_array()
            .unwrap()
            .iter()
            .all(|i| i["platform"] == "web")
    );
    let res = reqwest::get(format!("{base}/v1/search?q=x&platform=tv"))
        .await
        .unwrap();
    assert_eq!(res.status(), 400);
    let res = reqwest::get(format!("{base}/v1/patterns?q=checkout"))
        .await
        .unwrap();
    assert_eq!(res.status(), 200);
}

#[tokio::test]
async fn zero_result_queries_are_logged() {
    let st = common::state(&[]).await;
    let base = common::serve(st.clone()).await;
    let q = "qwxyzzy nonexistent widget";
    let res = reqwest::get(format!("{base}/v1/search?q={}", q.replace(' ', "+")))
        .await
        .unwrap();
    let body: serde_json::Value = res.json().await.unwrap();
    assert_eq!(body["total"], 0);
    let mut n = 0i64;
    for _ in 0..40 {
        n = sqlx::query_scalar(
            "select count(*) from public.search_queries where query = $1 and result_count = 0",
        )
        .bind(q)
        .fetch_one(&st.db)
        .await
        .unwrap();
        if n > 0 {
            break;
        }
        tokio::time::sleep(std::time::Duration::from_millis(25)).await;
    }
    assert_eq!(n, 1);
}

#[tokio::test]
async fn p95_under_150ms_on_seed_data() {
    let st = common::state(&[("CACHE_TTL_SECS", "0")]).await;
    let site = "https://1press.test";
    let queries = [
        "dark pricing page with yearly toggle",
        "onboarding with progress bar",
        "fintech dashboard like Mercury",
        "settings toggle",
        "mobile login",
        "paywall monthly yearly",
        "chat composer",
        "empty state illustration",
        "checkout card form",
        "monochrome dashboard",
        "playful onboarding",
        "sidebar table dense",
    ];
    // warm the connection pool and app list
    st.search
        .search_screens(&st.db, site, &req("warm"))
        .await
        .unwrap();
    let mut times = Vec::new();
    for round in 0..5 {
        for q in queries {
            let mut r = req(q);
            r.offset = Some(round); // defeat the cache
            let t = std::time::Instant::now();
            st.search.search_screens(&st.db, site, &r).await.unwrap();
            times.push(t.elapsed().as_secs_f64() * 1000.0);
        }
    }
    times.sort_by(f64::total_cmp);
    let p95 = times[(times.len() as f64 * 0.95) as usize - 1];
    eprintln!("search p95 = {p95:.1} ms over {} queries", times.len());
    assert!(p95 < 150.0, "p95 {p95} ms");
}
