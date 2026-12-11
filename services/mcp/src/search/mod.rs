//! Hybrid search over screens and patterns (CLAUDE.md section 11).
//!
//! Rankers: Postgres full-text (OR query, prefix on the last word), trigram word similarity,
//! facet boosts from query understanding, and text-embedding cosine when the `fastembed`
//! feature is on. Lists are fused with reciprocal rank fusion plus a small taste-score prior.

pub mod embed;
pub mod fusion;
pub mod query;

use std::{
    collections::HashMap,
    sync::Arc,
    time::{Duration, Instant},
};

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, PgPool, Postgres, QueryBuilder};
use tokio::sync::RwLock;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    error::{AppError, AppResult},
    models::{AppRef, Credit, PatternHit, PatternRef, ScreenHit, abs_url},
};
use fusion::{RankedList, fuse};

const CANDIDATES: i64 = 200;
pub const MAX_LIMIT: u32 = 60;
pub const DEFAULT_LIMIT: u32 = 24;

#[derive(
    Debug, Clone, Default, Serialize, Deserialize, ToSchema, JsonSchema, PartialEq, Eq, Hash,
)]
#[serde(deny_unknown_fields)]
pub struct Filters {
    /// web, ios or android.
    pub platform: Option<String>,
    /// Screen type slug, e.g. pricing-page, onboarding, dashboard.
    pub screen_type: Option<String>,
    /// UI element slug, e.g. toggle, progress-bar, date-picker.
    pub ui_element: Option<String>,
    /// Flow type slug, e.g. onboarding, sign-up, checkout.
    pub flow_type: Option<String>,
    /// App category, e.g. fintech, productivity.
    pub category: Option<String>,
    /// Style tag, e.g. minimal, playful, dense.
    pub style: Option<String>,
    /// A #rrggbb color; matches screens using a near color.
    pub color: Option<String>,
    /// App slug, e.g. linear.
    pub app: Option<String>,
    /// Creator handle, e.g. mira.
    pub creator: Option<String>,
    /// light or dark.
    pub theme: Option<String>,
    /// Captured on or after this date (YYYY-MM-DD).
    pub captured_after: Option<String>,
    /// Captured before this date (YYYY-MM-DD).
    pub captured_before: Option<String>,
}

#[derive(
    Debug, Clone, Copy, Default, Serialize, Deserialize, ToSchema, JsonSchema, PartialEq, Eq, Hash,
)]
#[serde(rename_all = "snake_case")]
pub enum Sort {
    #[default]
    Relevance,
    New,
    Trending,
    MostPulled,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize)]
pub enum Kind {
    Screens,
    Patterns,
}

#[derive(
    Debug, Clone, Default, Serialize, Deserialize, ToSchema, JsonSchema, PartialEq, Eq, Hash,
)]
pub struct SearchRequest {
    /// Plain-language query, e.g. "dark pricing page with yearly toggle". May be empty.
    #[serde(default)]
    pub q: String,
    #[serde(default)]
    pub filters: Filters,
    #[serde(default)]
    pub sort: Sort,
    pub limit: Option<u32>,
    pub offset: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema, JsonSchema)]
pub struct SearchPage<T> {
    pub query: String,
    pub items: Vec<T>,
    /// Number of matching items found (capped by the candidate pool).
    pub total: usize,
    pub next_offset: Option<u32>,
    /// What the query was understood as (facet boosts).
    pub understood: Understood,
    pub took_ms: f64,
    pub cached: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, ToSchema, JsonSchema)]
pub struct Understood {
    pub screen_types: Vec<String>,
    pub ui_elements: Vec<String>,
    pub styles: Vec<String>,
    pub categories: Vec<String>,
    pub platforms: Vec<String>,
    pub theme: Option<String>,
    pub apps: Vec<String>,
}

pub type ScreenPage = SearchPage<ScreenHit>;
/// (loaded at, [(slug, lowercase name)]).
type AppNames = (Option<Instant>, Arc<Vec<(String, String)>>);
pub type PatternPage = SearchPage<PatternHit>;

pub struct SearchEngine {
    screens: moka::future::Cache<String, Arc<ScreenPage>>,
    patterns: moka::future::Cache<String, Arc<PatternPage>>,
    apps: RwLock<AppNames>,
    embedder: Option<embed::Embedder>,
}

impl SearchEngine {
    pub fn new(ttl: Duration) -> Self {
        Self {
            screens: moka::future::Cache::builder()
                .max_capacity(5_000)
                .time_to_live(ttl)
                .build(),
            patterns: moka::future::Cache::builder()
                .max_capacity(5_000)
                .time_to_live(ttl)
                .build(),
            apps: RwLock::new((None, Arc::new(Vec::new()))),
            embedder: embed::Embedder::load(),
        }
    }

    pub fn has_embeddings(&self) -> bool {
        self.embedder.is_some()
    }

    pub async fn clear(&self) {
        self.screens.invalidate_all();
        self.patterns.invalidate_all();
        *self.apps.write().await = (None, Arc::new(Vec::new()));
    }

    async fn app_names(&self, db: &PgPool) -> AppResult<Arc<Vec<(String, String)>>> {
        {
            let g = self.apps.read().await;
            if let (Some(t), v) = &*g
                && t.elapsed() < Duration::from_secs(300)
            {
                return Ok(v.clone());
            }
        }
        let rows: Vec<(String, String)> =
            sqlx::query_as("select slug, lower(name) from public.apps where status = 'published'")
                .fetch_all(db)
                .await?;
        let v = Arc::new(rows);
        *self.apps.write().await = (Some(Instant::now()), v.clone());
        Ok(v)
    }

    pub async fn search_screens(
        &self,
        db: &PgPool,
        site: &str,
        req: &SearchRequest,
    ) -> AppResult<Arc<ScreenPage>> {
        let key = cache_key(Kind::Screens, req);
        if let Some(hit) = self.screens.get(&key).await {
            let mut page = (*hit).clone();
            page.cached = true;
            page.took_ms = 0.0;
            return Ok(Arc::new(page));
        }
        let t0 = Instant::now();
        let (ids, total, understood) = self.rank(db, Kind::Screens, req).await?;
        let items = hydrate_screens(db, site, &ids).await?;
        let page = Arc::new(finish(req, items, total, understood, t0));
        self.screens.insert(key, page.clone()).await;
        Ok(page)
    }

    pub async fn search_patterns(
        &self,
        db: &PgPool,
        site: &str,
        req: &SearchRequest,
    ) -> AppResult<Arc<PatternPage>> {
        let key = cache_key(Kind::Patterns, req);
        if let Some(hit) = self.patterns.get(&key).await {
            let mut page = (*hit).clone();
            page.cached = true;
            page.took_ms = 0.0;
            return Ok(Arc::new(page));
        }
        let t0 = Instant::now();
        let (ids, total, understood) = self.rank(db, Kind::Patterns, req).await?;
        let items = hydrate_patterns(db, site, &ids).await?;
        let page = Arc::new(finish(req, items, total, understood, t0));
        self.patterns.insert(key, page.clone()).await;
        Ok(page)
    }

    /// Returns the page of (id, score) in order, the total candidate count, and what was understood.
    async fn rank(
        &self,
        db: &PgPool,
        kind: Kind,
        req: &SearchRequest,
    ) -> AppResult<(Vec<(Uuid, f64)>, usize, Understood)> {
        validate(&req.filters)?;
        let limit = req.limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT) as usize;
        let offset = req.offset.unwrap_or(0).min(1000) as usize;
        let q = req.q.trim();
        let apps = self.app_names(db).await?;
        let parsed = query::parse(q, &apps);
        let understood = Understood {
            screen_types: parsed.screen_types.clone(),
            ui_elements: parsed.elements.clone(),
            styles: parsed.styles.clone(),
            categories: parsed.categories.clone(),
            platforms: parsed.platforms.clone(),
            theme: parsed.theme.clone(),
            apps: parsed.apps.clone(),
        };

        if q.is_empty() || req.sort != Sort::Relevance {
            let all = browse(db, kind, &req.filters, req.sort, q, &parsed).await?;
            let total = all.len();
            let page = all
                .into_iter()
                .skip(offset)
                .take(limit)
                .map(|id| (id, 0.0))
                .collect();
            return Ok((page, total, understood));
        }

        let mut lists = Vec::new();
        if let Some(tsq) = query::tsquery(&parsed.terms, true) {
            lists.push(RankedList {
                name: "fts",
                weight: 1.0,
                ids: fts(db, kind, &req.filters, &tsq).await?,
            });
        }
        if parsed.text.len() >= 3 {
            lists.push(RankedList {
                name: "trigram",
                weight: 0.5,
                ids: trigram(db, kind, &req.filters, &parsed.text).await?,
            });
        }
        if parsed.has_facets() {
            lists.push(RankedList {
                name: "facets",
                weight: 1.5,
                ids: facets(db, kind, &req.filters, &parsed).await?,
            });
        }
        if let Some(emb) = &self.embedder
            && let Some(vec) = emb.embed(q).await
        {
            lists.push(RankedList {
                name: "vector",
                weight: 1.0,
                ids: vector(db, kind, &req.filters, &vec).await?,
            });
        }
        let union: Vec<Uuid> = {
            let mut v: Vec<Uuid> = lists.iter().flat_map(|l| l.ids.iter().copied()).collect();
            v.sort();
            v.dedup();
            v
        };
        let taste = taste_scores(db, kind, &union).await?;
        let fused = fuse(&lists, &taste);
        let total = fused.len();
        Ok((
            fused.into_iter().skip(offset).take(limit).collect(),
            total,
            understood,
        ))
    }
}

fn cache_key(kind: Kind, req: &SearchRequest) -> String {
    format!(
        "{kind:?}:{}",
        serde_json::to_string(req).unwrap_or_default()
    )
}

fn finish<T: Clone>(
    req: &SearchRequest,
    items: Vec<T>,
    total: usize,
    understood: Understood,
    t0: Instant,
) -> SearchPage<T> {
    let limit = req.limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT);
    let offset = req.offset.unwrap_or(0);
    let next = offset as usize + items.len();
    SearchPage {
        query: req.q.trim().to_string(),
        next_offset: if next < total && items.len() as u32 == limit {
            Some(next as u32)
        } else {
            None
        },
        items,
        total,
        understood,
        took_ms: (t0.elapsed().as_secs_f64() * 1000.0 * 100.0).round() / 100.0,
        cached: false,
    }
}

const PLATFORMS: &[&str] = &["web", "ios", "android"];

fn is_slug(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 64
        && s.chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '_')
}

fn parse_date(s: &str, field: &str) -> AppResult<chrono::NaiveDate> {
    chrono::NaiveDate::parse_from_str(s, "%Y-%m-%d")
        .map_err(|_| AppError::BadRequest(format!("{field} must be a date like 2026-01-31")))
}

/// Reject malformed filters with a clear message instead of silently returning nothing.
pub fn validate(f: &Filters) -> AppResult<()> {
    if let Some(p) = &f.platform
        && !PLATFORMS.contains(&p.as_str())
    {
        return Err(AppError::BadRequest(
            "platform must be web, ios or android".into(),
        ));
    }
    if let Some(t) = &f.theme
        && t != "light"
        && t != "dark"
    {
        return Err(AppError::BadRequest("theme must be light or dark".into()));
    }
    for (name, v) in [
        ("screen_type", &f.screen_type),
        ("ui_element", &f.ui_element),
        ("flow_type", &f.flow_type),
        ("category", &f.category),
        ("style", &f.style),
        ("app", &f.app),
        ("creator", &f.creator),
    ] {
        if let Some(v) = v
            && !is_slug(v)
        {
            return Err(AppError::BadRequest(format!(
                "{name} must be a lowercase slug"
            )));
        }
    }
    if let Some(c) = &f.color
        && !(c.len() == 7 && c.starts_with('#') && c[1..].chars().all(|x| x.is_ascii_hexdigit()))
    {
        return Err(AppError::BadRequest(
            "color must be a #rrggbb hex value".into(),
        ));
    }
    if let Some(d) = &f.captured_after {
        parse_date(d, "captured_after")?;
    }
    if let Some(d) = &f.captured_before {
        parse_date(d, "captured_before")?;
    }
    Ok(())
}

fn id_col(kind: Kind) -> &'static str {
    match kind {
        Kind::Screens => "s.id",
        Kind::Patterns => "p.id",
    }
}

/// FROM + WHERE with every filter applied. Values always go through binds.
fn base(qb: &mut QueryBuilder<Postgres>, kind: Kind, f: &Filters) {
    qb.push(" from public.screens s join public.apps a on a.id = s.app_id");
    if kind == Kind::Patterns {
        qb.push(" join public.patterns p on p.screen_id = s.id and p.status = 'published'");
    }
    qb.push(" where s.status = 'published' and a.status = 'published'");
    if let Some(v) = &f.platform {
        qb.push(" and s.platform = ").push_bind(v.clone());
    }
    if let Some(v) = &f.theme {
        qb.push(" and s.theme = ").push_bind(v.clone());
    }
    if let Some(v) = &f.screen_type {
        qb.push(" and s.screen_type = ").push_bind(v.clone());
    }
    if let Some(v) = &f.ui_element {
        qb.push(" and ")
            .push_bind(v.clone())
            .push(" = any(s.ui_elements)");
    }
    if let Some(v) = &f.style {
        qb.push(" and ")
            .push_bind(v.clone())
            .push(" = any(s.styles)");
    }
    if let Some(v) = &f.category {
        qb.push(" and a.category = ").push_bind(v.clone());
    }
    if let Some(v) = &f.app {
        qb.push(" and a.slug = ").push_bind(v.clone());
    }
    if let Some(v) = &f.color {
        qb.push(" and public.colors_near(s.colors, ")
            .push_bind(v.to_lowercase())
            .push(", 60)");
    }
    if let Some(v) = &f.flow_type {
        qb.push(" and exists (select 1 from public.flows fl where fl.status = 'published' and s.id = any(fl.screen_ids) and fl.flow_type = ")
            .push_bind(v.clone())
            .push(")");
    }
    if let Some(v) = &f.creator {
        match kind {
            Kind::Patterns => {
                qb.push(" and exists (select 1 from public.profiles pr where pr.id = p.creator_id and pr.handle = ")
                    .push_bind(v.clone())
                    .push(")");
            }
            Kind::Screens => {
                qb.push(" and exists (select 1 from public.patterns pp join public.profiles pr on pr.id = pp.creator_id where pp.screen_id = s.id and pp.status = 'published' and pr.handle = ")
                    .push_bind(v.clone())
                    .push(")");
            }
        }
    }
    if let Some(Ok(d)) = f
        .captured_after
        .as_deref()
        .map(|d| parse_date(d, "captured_after"))
    {
        qb.push(" and s.captured_at >= ").push_bind(d);
    }
    if let Some(Ok(d)) = f
        .captured_before
        .as_deref()
        .map(|d| parse_date(d, "captured_before"))
    {
        qb.push(" and s.captured_at < ").push_bind(d);
    }
}

async fn fts(db: &PgPool, kind: Kind, f: &Filters, tsq: &str) -> AppResult<Vec<Uuid>> {
    let doc = match kind {
        Kind::Screens => "s.search",
        Kind::Patterns => "(p.search || s.search)",
    };
    let mut qb = QueryBuilder::<Postgres>::new(format!("select {} as id", id_col(kind)));
    base(&mut qb, kind, f);
    qb.push(format!(" and {doc} @@ to_tsquery('english', "))
        .push_bind(tsq.to_string())
        .push(")");
    qb.push(format!(
        " order by ts_rank_cd({doc}, to_tsquery('english', "
    ))
    .push_bind(tsq.to_string());
    qb.push("), 32) desc, s.taste_score desc nulls last limit ")
        .push_bind(CANDIDATES);
    Ok(qb.build_query_scalar::<Uuid>().fetch_all(db).await?)
}

async fn trigram(db: &PgPool, kind: Kind, f: &Filters, text: &str) -> AppResult<Vec<Uuid>> {
    let expr = "(coalesce(s.title, '') || ' ' || coalesce(s.summary, ''))";
    let mut qb = QueryBuilder::<Postgres>::new(format!("select {} as id", id_col(kind)));
    base(&mut qb, kind, f);
    qb.push(" and ")
        .push_bind(text.to_string())
        .push(format!(" <% {expr}"));
    qb.push(" order by word_similarity(")
        .push_bind(text.to_string())
        .push(format!(", {expr}) desc limit "));
    qb.push_bind(CANDIDATES);
    Ok(qb.build_query_scalar::<Uuid>().fetch_all(db).await?)
}

async fn facets(db: &PgPool, kind: Kind, f: &Filters, p: &query::Parsed) -> AppResult<Vec<Uuid>> {
    let mut qb =
        QueryBuilder::<Postgres>::new(format!("select id from (select {} as id, (", id_col(kind)));
    qb.push("(case when s.screen_type = any(")
        .push_bind(p.screen_types.clone())
        .push(") then 4 else 0 end)");
    qb.push(" + (select count(*) from unnest(s.ui_elements) e where e = any(")
        .push_bind(p.elements.clone())
        .push("))::int * 2");
    qb.push(" + (select count(*) from unnest(s.styles) st where st = any(")
        .push_bind(p.styles.clone())
        .push("))::int");
    qb.push(" + (case when a.category = any(")
        .push_bind(p.categories.clone())
        .push(") then 1 else 0 end)");
    qb.push(" + (case when s.platform = any(")
        .push_bind(p.platforms.clone())
        .push(") then 1 else 0 end)");
    qb.push(" + (case when s.theme = ")
        .push_bind(p.theme.clone())
        .push(" then 2 else 0 end)");
    qb.push(" + (case when a.slug = any(")
        .push_bind(p.apps.clone())
        .push(") then 3 else 0 end)");
    qb.push(") as facet_score, s.taste_score");
    base(&mut qb, kind, f);
    qb.push(
        ") x where facet_score > 0 order by facet_score desc, taste_score desc nulls last limit ",
    )
    .push_bind(CANDIDATES);
    Ok(qb.build_query_scalar::<Uuid>().fetch_all(db).await?)
}

async fn vector(db: &PgPool, kind: Kind, f: &Filters, v: &[f32]) -> AppResult<Vec<Uuid>> {
    let lit = embed::to_pgvector(v);
    let mut qb = QueryBuilder::<Postgres>::new(format!("select {} as id", id_col(kind)));
    base(&mut qb, kind, f);
    qb.push(" and s.text_embedding is not null order by s.text_embedding <=> ")
        .push_bind(lit)
        .push("::vector limit ")
        .push_bind(CANDIDATES);
    Ok(qb.build_query_scalar::<Uuid>().fetch_all(db).await?)
}

/// Browse without a query, or with an explicit non-relevance sort.
async fn browse(
    db: &PgPool,
    kind: Kind,
    f: &Filters,
    sort: Sort,
    q: &str,
    parsed: &query::Parsed,
) -> AppResult<Vec<Uuid>> {
    let item_type = if kind == Kind::Screens {
        "screen"
    } else {
        "pattern"
    };
    let mut qb = QueryBuilder::<Postgres>::new(format!("select {} as id", id_col(kind)));
    base(&mut qb, kind, f);
    if !q.is_empty() {
        let doc = if kind == Kind::Screens {
            "s.search"
        } else {
            "(p.search || s.search)"
        };
        match query::tsquery(&parsed.terms, true) {
            Some(tsq) => {
                qb.push(format!(" and {doc} @@ to_tsquery('english', "))
                    .push_bind(tsq.to_string())
                    .push(")");
            }
            None => {
                qb.push(" and false");
            }
        }
    }
    let stats = format!(
        "(select {{col}} from public.item_stats st where st.item_type = '{item_type}' and st.item_id = {})",
        id_col(kind)
    );
    match sort {
        Sort::New => qb.push(" order by s.captured_at desc, s.id"),
        Sort::Trending => qb.push(format!(
            " order by coalesce({}, 0) desc, s.taste_score desc nulls last, s.id",
            stats.replace("{col}", "pulls_7d")
        )),
        Sort::MostPulled => qb.push(format!(
            " order by coalesce({}, 0) desc, s.taste_score desc nulls last, s.id",
            stats.replace("{col}", "pulls")
        )),
        Sort::Relevance => {
            if kind == Kind::Patterns {
                qb.push(" order by p.featured_at desc nulls last, p.rubric_avg desc nulls last, s.taste_score desc nulls last, p.id")
            } else {
                qb.push(" order by s.taste_score desc nulls last, s.captured_at desc, s.id")
            }
        }
    };
    qb.push(" limit 1000");
    Ok(qb.build_query_scalar::<Uuid>().fetch_all(db).await?)
}

async fn taste_scores(db: &PgPool, kind: Kind, ids: &[Uuid]) -> AppResult<HashMap<Uuid, i32>> {
    if ids.is_empty() {
        return Ok(HashMap::new());
    }
    let sql = match kind {
        Kind::Screens => {
            "select id, coalesce(taste_score, 50) from public.screens where id = any($1)"
        }
        Kind::Patterns => {
            "select p.id, coalesce(round(p.rubric_avg * 20)::int, s.taste_score, 50) from public.patterns p join public.screens s on s.id = p.screen_id where p.id = any($1)"
        }
    };
    let rows: Vec<(Uuid, i32)> = sqlx::query_as(sql).bind(ids).fetch_all(db).await?;
    Ok(rows.into_iter().collect())
}

#[derive(FromRow)]
struct ScreenRow {
    id: Uuid,
    title: Option<String>,
    screen_type: Option<String>,
    platform: String,
    theme: String,
    summary: Option<String>,
    ui_elements: Vec<String>,
    styles: Vec<String>,
    colors: Vec<String>,
    image_url: String,
    thumb_url: Option<String>,
    taste_score: Option<i32>,
    source: String,
    app_slug: String,
    app_name: String,
    app_category: Option<String>,
    credit_name: String,
    credit_url: String,
    pattern_slug: Option<String>,
    pattern_title: Option<String>,
}

pub const SCREEN_SELECT: &str = "select s.id, s.title, s.screen_type, s.platform, s.theme, s.summary, s.ui_elements, s.styles, s.colors, s.image_url, s.thumb_url, s.taste_score, s.source, a.slug as app_slug, a.name as app_name, a.category as app_category, a.credit_name, a.credit_url, pt.slug as pattern_slug, pt.title as pattern_title from public.screens s join public.apps a on a.id = s.app_id left join lateral (select slug, title from public.patterns where screen_id = s.id and status = 'published' order by featured_at desc nulls last limit 1) pt on true";

fn screen_hit(site: &str, r: ScreenRow, score: Option<f64>) -> ScreenHit {
    let url = format!("{site}/screens/{}", r.id);
    ScreenHit {
        id: r.id,
        title: r.title,
        app: AppRef {
            slug: r.app_slug.clone(),
            name: r.app_name,
            url: format!("{site}/a/{}", r.app_slug),
            category: r.app_category,
        },
        screen_type: r.screen_type,
        platform: r.platform,
        theme: r.theme,
        summary: r.summary,
        ui_elements: r.ui_elements,
        styles: r.styles,
        colors: r.colors,
        thumbnail_url: abs_url(site, r.thumb_url.as_deref().unwrap_or(&r.image_url)),
        image_url: abs_url(site, &r.image_url),
        taste_score: r.taste_score,
        label: (r.source == "explorer").then(|| "auto-captured".to_string()),
        pattern: match (r.pattern_slug, r.pattern_title) {
            (Some(slug), Some(title)) => Some(PatternRef {
                url: format!("{site}/p/{slug}"),
                slug,
                title,
            }),
            _ => None,
        },
        credit: Credit::new(&r.credit_name, &r.credit_url, &url, None),
        url,
        score,
    }
}

async fn hydrate_screens(
    db: &PgPool,
    site: &str,
    ids: &[(Uuid, f64)],
) -> AppResult<Vec<ScreenHit>> {
    if ids.is_empty() {
        return Ok(Vec::new());
    }
    let only: Vec<Uuid> = ids.iter().map(|x| x.0).collect();
    let rows: Vec<ScreenRow> = sqlx::query_as(sqlx::AssertSqlSafe(format!(
        "{SCREEN_SELECT} where s.id = any($1)"
    )))
    .bind(&only)
    .fetch_all(db)
    .await?;
    let mut by_id: HashMap<Uuid, ScreenRow> = rows.into_iter().map(|r| (r.id, r)).collect();
    Ok(ids
        .iter()
        .filter_map(|(id, score)| {
            by_id
                .remove(id)
                .map(|r| screen_hit(site, r, (*score > 0.0).then_some(round4(*score))))
        })
        .collect())
}

/// Fetch one published screen by id.
pub async fn get_screen(db: &PgPool, site: &str, id: Uuid) -> AppResult<ScreenHit> {
    let row: Option<ScreenRow> = sqlx::query_as(sqlx::AssertSqlSafe(format!(
        "{SCREEN_SELECT} where s.id = $1 and s.status = 'published' and a.status = 'published'"
    )))
    .bind(id)
    .fetch_optional(db)
    .await?;
    row.map(|r| screen_hit(site, r, None))
        .ok_or(AppError::NotFound)
}

fn round4(x: f64) -> f64 {
    (x * 10_000.0).round() / 10_000.0
}

#[derive(FromRow)]
struct PatternRow {
    id: Uuid,
    slug: String,
    title: String,
    summary: Option<String>,
    why: serde_json::Value,
    rubric_avg: Option<f32>,
    featured: bool,
    screen_type: Option<String>,
    platform: String,
    image_url: String,
    thumb_url: Option<String>,
    app_slug: String,
    app_name: String,
    app_category: Option<String>,
    credit_name: String,
    credit_url: String,
    creator_handle: Option<String>,
    creator_name: Option<String>,
}

/// One-line "why it works" from up to three why points.
pub fn why_summary(why: &serde_json::Value) -> String {
    let pts: Vec<String> = why
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|p| {
                    p.get("point")
                        .and_then(|x| x.as_str())
                        .or_else(|| p.as_str())
                })
                .take(3)
                .map(|s| s.trim().trim_end_matches('.').to_string())
                .collect()
        })
        .unwrap_or_default();
    if pts.is_empty() {
        String::new()
    } else {
        format!("{}.", pts.join("; "))
    }
}

/// Credit for a pattern: the creator when one published it, else the app.
pub fn pattern_credit(
    site: &str,
    source: &str,
    credit_name: &str,
    credit_url: &str,
    handle: Option<&str>,
    creator_name: Option<&str>,
) -> Credit {
    match handle {
        Some(h) => {
            let mut c = Credit::new(
                creator_name.unwrap_or(h),
                &format!("{site}/@{h}"),
                source,
                Some(h),
            );
            c.text = format!(
                "Pattern by @{h} (in the spirit of {credit_name}). Found on 1press: {source}"
            );
            c
        }
        None => Credit::new(credit_name, credit_url, source, None),
    }
}

async fn hydrate_patterns(
    db: &PgPool,
    site: &str,
    ids: &[(Uuid, f64)],
) -> AppResult<Vec<PatternHit>> {
    if ids.is_empty() {
        return Ok(Vec::new());
    }
    let only: Vec<Uuid> = ids.iter().map(|x| x.0).collect();
    let rows: Vec<PatternRow> = sqlx::query_as(
        "select p.id, p.slug, p.title, p.summary, p.why, p.rubric_avg, p.featured_at is not null as featured, s.screen_type, s.platform, s.image_url, s.thumb_url, a.slug as app_slug, a.name as app_name, a.category as app_category, a.credit_name, a.credit_url, pr.handle as creator_handle, pr.name as creator_name from public.patterns p join public.screens s on s.id = p.screen_id join public.apps a on a.id = s.app_id left join public.profiles pr on pr.id = p.creator_id where p.id = any($1)",
    )
    .bind(&only)
    .fetch_all(db)
    .await?;
    let mut by_id: HashMap<Uuid, PatternRow> = rows.into_iter().map(|r| (r.id, r)).collect();
    Ok(ids
        .iter()
        .filter_map(|(id, score)| {
            by_id.remove(id).map(|r| {
                let url = format!("{site}/p/{}", r.slug);
                PatternHit {
                    id: r.id,
                    why_summary: why_summary(&r.why),
                    credit: pattern_credit(
                        site,
                        &url,
                        &r.credit_name,
                        &r.credit_url,
                        r.creator_handle.as_deref(),
                        r.creator_name.as_deref(),
                    ),
                    slug: r.slug,
                    title: r.title,
                    summary: r.summary,
                    app: AppRef {
                        url: format!("{site}/a/{}", r.app_slug),
                        slug: r.app_slug,
                        name: r.app_name,
                        category: r.app_category,
                    },
                    screen_type: r.screen_type,
                    platform: r.platform,
                    thumbnail_url: abs_url(site, r.thumb_url.as_deref().unwrap_or(&r.image_url)),
                    rubric_avg: r.rubric_avg,
                    featured: r.featured,
                    url,
                    score: (*score > 0.0).then_some(round4(*score)),
                }
            })
        })
        .collect())
}

/// Record a query for search quality and the Explorer backlog (zero-result queries). Fire and forget.
pub fn log_query(
    db: PgPool,
    q: String,
    filters: Filters,
    result_count: usize,
    source: &'static str,
) {
    if q.trim().is_empty() {
        return;
    }
    tokio::spawn(async move {
        let filters = serde_json::to_value(&filters).unwrap_or_default();
        if let Err(e) = sqlx::query("insert into public.search_queries (query, filters, result_count, source) values ($1, $2, $3, $4)")
            .bind(q.chars().take(300).collect::<String>())
            .bind(filters)
            .bind(result_count as i32)
            .bind(source)
            .execute(&db)
            .await
        {
            tracing::warn!(error = %e, "could not log search query");
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_rejects_bad_filters() {
        assert!(
            validate(&Filters {
                platform: Some("tv".into()),
                ..Default::default()
            })
            .is_err()
        );
        assert!(
            validate(&Filters {
                color: Some("red".into()),
                ..Default::default()
            })
            .is_err()
        );
        assert!(
            validate(&Filters {
                screen_type: Some("Pricing Page".into()),
                ..Default::default()
            })
            .is_err()
        );
        assert!(
            validate(&Filters {
                captured_after: Some("yesterday".into()),
                ..Default::default()
            })
            .is_err()
        );
        assert!(
            validate(&Filters {
                platform: Some("ios".into()),
                color: Some("#5E6AD2".into()),
                captured_after: Some("2026-01-01".into()),
                ..Default::default()
            })
            .is_ok()
        );
    }

    #[test]
    fn why_summary_joins_three_points() {
        let why = serde_json::json!([{"point": "One accent."}, {"point": "Clear hierarchy"}, {"point": "Real copy"}, {"point": "x"}]);
        assert_eq!(why_summary(&why), "One accent; Clear hierarchy; Real copy.");
        assert_eq!(why_summary(&serde_json::json!(null)), "");
    }
}
