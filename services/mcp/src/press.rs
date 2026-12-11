//! Press my app from the MCP and API (P2-10, CLAUDE.md section 12).
//!
//! The service does not run presses itself: it queues a row in `public.presses`, exactly as the
//! web app does, and the press worker (apps/workers/src/press) claims it. Cache keys, limits and
//! taste ids match the press lane (packages/taste/src/press/limits.ts) so a press made here is
//! reused on the site and the other way round.

use std::{net::IpAddr, time::Duration};

use serde::Serialize;
use sha2::{Digest, Sha256};
use sqlx::{FromRow, PgPool};
use uuid::Uuid;

use crate::{
    error::{AppError, AppResult},
    models::abs_url,
    repo::Caller,
};

/// Free presses per UTC day (section 39), same numbers as the web.
pub const LIMIT_ANONYMOUS: i64 = 3;
pub const LIMIT_MEMBER: i64 = 10;
pub const BUILTIN_TASTES: [&str; 4] = ["linear", "stripe", "things", "arc"];
pub const SURPRISE: &str = "surprise";
/// Finished presses are reused for a week (PRESS_CACHE_HOURS).
const CACHE_HOURS: i64 = 24 * 7;

/// Same normalization as `normalizePressUrl`: lowercase host, no fragment, default port dropped,
/// tracking params removed, remaining params sorted, no trailing slash on the path.
pub fn normalize_url(raw: &str) -> Option<String> {
    let mut u = url::Url::parse(raw.trim()).ok()?;
    u.set_fragment(None);
    let mut params: Vec<(String, String)> = u
        .query_pairs()
        .filter(|(k, _)| !is_tracking(k))
        .map(|(k, v)| (k.into_owned(), v.into_owned()))
        .collect();
    params.sort_by(|a, b| a.0.cmp(&b.0));
    if params.is_empty() {
        u.set_query(None);
    } else {
        u.query_pairs_mut().clear().extend_pairs(params);
    }
    let path = u.path().to_string();
    if path.len() > 1 && path.ends_with('/') {
        u.set_path(path.trim_end_matches('/'));
    }
    Some(u.to_string())
}

fn is_tracking(k: &str) -> bool {
    let k = k.to_ascii_lowercase();
    k.starts_with("utm_")
        || k.starts_with("fbclid")
        || k.starts_with("gclid")
        || k == "ref"
        || k.starts_with("mc_")
}

/// Cache key shared with the web: `u_` + first 40 hex chars of sha256(normalized URL).
pub fn input_hash(normalized: &str) -> String {
    let h = hex::encode(Sha256::digest(normalized.as_bytes()));
    format!("u_{}", &h[..40])
}

/// Public http(s) URLs only. The worker re-checks after DNS resolution (section 32); this
/// rejects the obvious cases early with a clear message.
pub fn check_url(raw: &str) -> AppResult<String> {
    let bad = |m: &str| AppError::BadRequest(m.to_string());
    if raw.trim().is_empty() {
        return Err(bad(
            "Give a public link to a web page, e.g. https://example.com/pricing.",
        ));
    }
    if raw.len() > 2048 {
        return Err(bad("That link is too long."));
    }
    let with_scheme = if raw.contains("://") {
        raw.trim().to_string()
    } else {
        format!("https://{}", raw.trim())
    };
    let u = url::Url::parse(&with_scheme).map_err(|_| bad("That is not a valid link."))?;
    if !matches!(u.scheme(), "http" | "https") {
        return Err(bad("Only http and https links can be pressed."));
    }
    if !u.username().is_empty() || u.password().is_some() {
        return Err(bad("Links with a username or password cannot be pressed."));
    }
    let host = u
        .host_str()
        .ok_or_else(|| bad("That link has no host."))?
        .to_ascii_lowercase();
    let ip_host = host.trim_start_matches('[').trim_end_matches(']');
    if let Ok(ip) = ip_host.parse::<IpAddr>() {
        if !is_public_ip(ip) {
            return Err(bad("Only public sites can be pressed."));
        }
    } else if host == "localhost"
        || host.ends_with(".localhost")
        || host.ends_with(".local")
        || host.ends_with(".internal")
        || !host.contains('.')
    {
        return Err(bad("Only public sites can be pressed."));
    }
    normalize_url(u.as_str()).ok_or_else(|| bad("That is not a valid link."))
}

fn is_public_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v) => {
            let o = v.octets();
            !(v.is_private()
                || v.is_loopback()
                || v.is_link_local()
                || v.is_broadcast()
                || v.is_documentation()
                || v.is_unspecified()
                || o[0] == 0
                || (o[0] == 100 && (64..128).contains(&o[1]))
                || o[0] >= 224)
        }
        IpAddr::V6(v) => {
            let s = v.segments();
            !(v.is_loopback()
                || v.is_unspecified()
                || (s[0] & 0xfe00) == 0xfc00
                || (s[0] & 0xffc0) == 0xfe80
                || v.to_ipv4_mapped()
                    .is_some_and(|m| !is_public_ip(IpAddr::V4(m))))
        }
    }
}

/// Resolve a taste argument to a press taste id: a built-in name, "surprise", or a published
/// public system (by slug, with or without the `system:` prefix).
pub async fn resolve_taste(db: &PgPool, raw: Option<&str>) -> AppResult<String> {
    let t = raw.unwrap_or(SURPRISE).trim().to_ascii_lowercase();
    if t.is_empty() || t == SURPRISE || t == "surprise me" {
        return Ok(SURPRISE.into());
    }
    if BUILTIN_TASTES.contains(&t.as_str()) {
        return Ok(t);
    }
    let slug = t.strip_prefix("system:").unwrap_or(&t);
    let found: Option<String> = sqlx::query_scalar(
        "select s.slug from public.systems s
         where s.status = 'published' and s.visibility = 'public' and s.current_version_id is not null
           and (s.slug = $1 or s.slug = $1 || '-inspired')
         order by (s.slug = $1) desc limit 1",
    )
    .bind(slug)
    .fetch_optional(db)
    .await?;
    match found {
        Some(s) => Ok(format!("system:{s}")),
        None => Err(AppError::BadRequest(format!(
            "Unknown taste \"{t}\". Use linear, stripe, things, arc, surprise, or a design system slug from search_systems."
        ))),
    }
}

/// Today's presses for this caller (cache copies are free), and the daily limit.
pub async fn usage(db: &PgPool, caller: &Caller) -> AppResult<(i64, i64)> {
    let limit = if caller.user_id.is_some() {
        LIMIT_MEMBER
    } else {
        LIMIT_ANONYMOUS
    };
    let used: i64 = sqlx::query_scalar(
        "select count(*) from public.presses
         where created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
           and mode <> 'cache'
           and (($1::uuid is not null and user_id = $1) or ($1::uuid is null and visitor_hash = $2))",
    )
    .bind(caller.user_id)
    .bind(caller.visitor_hash.as_deref().unwrap_or("unknown"))
    .fetch_one(db)
    .await?;
    Ok((used, limit))
}

#[derive(Debug, Clone, Serialize, schemars::JsonSchema, utoipa::ToSchema)]
pub struct PressStarted {
    pub id: Uuid,
    pub cached: bool,
    /// Presses left today after this one.
    pub remaining: i64,
}

/// Queue a press (or copy a cached one). Enforces the daily limit.
pub async fn start(
    db: &PgPool,
    caller: &Caller,
    url: &str,
    taste: &str,
) -> AppResult<PressStarted> {
    let hash = input_hash(url);
    let visitor = if caller.user_id.is_some() {
        None
    } else {
        caller.visitor_hash.clone()
    };
    if taste != SURPRISE {
        let cached: Option<Uuid> = sqlx::query_scalar(
            "insert into public.presses (
               user_id, visitor_hash, input_url, upload_url, input_kind, input_hash, taste_id,
               status, score, marks, tokens, before_url, before_mobile_url, after_url, after_html, prompt,
               outline, cards, public, mode, cached_from, progress, duration_ms, started_at, finished_at)
             select $1, $2, $3, src.upload_url, src.input_kind, src.input_hash, src.taste_id,
               'done', src.score, src.marks, src.tokens, src.before_url, src.before_mobile_url, src.after_url,
               src.after_html, src.prompt, src.outline, src.cards, true, 'cache', src.id,
               jsonb_build_array(jsonb_build_object('status', 'done', 'at', now())), 0, now(), now()
             from public.presses src
             where src.input_hash = $4 and src.taste_id = $5 and src.status = 'done'
               and src.created_at >= now() - make_interval(hours => $6)
             order by src.created_at desc limit 1
             returning id",
        )
        .bind(caller.user_id)
        .bind(&visitor)
        .bind(url)
        .bind(&hash)
        .bind(taste)
        .bind(CACHE_HOURS as i32)
        .fetch_optional(db)
        .await?;
        if let Some(id) = cached {
            let (used, limit) = usage(db, caller).await?;
            return Ok(PressStarted {
                id,
                cached: true,
                remaining: (limit - used).max(0),
            });
        }
    }
    let (used, limit) = usage(db, caller).await?;
    if used >= limit {
        return Err(AppError::BadRequest(if caller.user_id.is_some() {
            format!("You have used your {limit} free presses today. More tomorrow (UTC).")
        } else {
            format!(
                "You have used the {limit} free presses for today. Add a free 1press API key for {LIMIT_MEMBER} a day."
            )
        }));
    }
    let id: Uuid = sqlx::query_scalar(
        "insert into public.presses (user_id, visitor_hash, input_url, input_kind, input_hash, taste_id, status, public, progress)
         values ($1, $2, $3, 'url', $4, $5, 'queued', true, jsonb_build_array(jsonb_build_object('status', 'queued', 'at', now())))
         returning id",
    )
    .bind(caller.user_id)
    .bind(&visitor)
    .bind(url)
    .bind(&hash)
    .bind(taste)
    .fetch_one(db)
    .await?;
    Ok(PressStarted {
        id,
        cached: false,
        remaining: (limit - used - 1).max(0),
    })
}

#[derive(FromRow)]
struct PressRow {
    id: Uuid,
    user_id: Option<Uuid>,
    input_url: Option<String>,
    taste_id: String,
    status: String,
    error: Option<String>,
    score: Option<i32>,
    marks: serde_json::Value,
    tokens: serde_json::Value,
    before_url: Option<String>,
    after_url: Option<String>,
    prompt: Option<String>,
    public: bool,
    mode: String,
}

/// A press as handed to AI tools.
#[derive(Debug, Clone, Serialize, schemars::JsonSchema, utoipa::ToSchema)]
pub struct PressResult {
    pub id: Uuid,
    /// queued, capturing, scoring, reprinting, done or failed.
    pub status: String,
    pub done: bool,
    pub url: Option<String>,
    pub taste: String,
    pub score: Option<i32>,
    /// Top marks with fixes, most severe first.
    pub marks: serde_json::Value,
    pub tokens: serde_json::Value,
    pub prompt: Option<String>,
    pub before_image: Option<String>,
    pub after_image: Option<String>,
    /// Shareable result page.
    pub result_url: String,
    pub error: Option<String>,
    /// ai, rules or cache.
    pub mode: String,
    pub note: String,
}

/// A press the caller may read: public ones, or their own.
pub async fn get(db: &PgPool, site: &str, id: &str, caller: &Caller) -> AppResult<PressResult> {
    let id = Uuid::parse_str(id.trim()).map_err(|_| AppError::NotFound)?;
    let r: PressRow = sqlx::query_as(
        "select id, user_id, input_url, taste_id, status, error, score, marks, tokens, before_url, after_url, prompt, public, mode
         from public.presses where id = $1",
    )
    .bind(id)
    .fetch_optional(db)
    .await?
    .ok_or(AppError::NotFound)?;
    if !r.public && (r.user_id.is_none() || r.user_id != caller.user_id) {
        return Err(AppError::NotFound);
    }
    let result_url = format!("{site}/r/{}", r.id);
    let done = r.status == "done";
    let prompt = r.prompt.map(|p| {
        if p.contains("1press") {
            p
        } else {
            format!("{}\n\nPressed on 1press: {result_url}", p.trim_end())
        }
    });
    Ok(PressResult {
        id: r.id,
        done,
        url: r.input_url,
        taste: r.taste_id,
        score: r.score,
        marks: r.marks,
        tokens: r.tokens,
        prompt,
        before_image: r.before_url.map(|u| abs_url(site, &u)),
        after_image: r.after_url.map(|u| abs_url(site, &u)),
        error: r.error,
        mode: r.mode,
        note: "Reprints are inspired by the chosen taste, not affiliated with it. Logos are never reproduced.".into(),
        result_url,
        status: r.status,
    })
}

/// Poll until the worker finishes or `wait` passes.
pub async fn wait(
    db: &PgPool,
    site: &str,
    id: Uuid,
    caller: &Caller,
    wait: Duration,
) -> AppResult<PressResult> {
    let deadline = tokio::time::Instant::now() + wait;
    loop {
        let r = get(db, site, &id.to_string(), caller).await?;
        if r.done || r.status == "failed" || tokio::time::Instant::now() >= deadline {
            return Ok(r);
        }
        tokio::time::sleep(Duration::from_millis(500)).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Vectors computed with the press lane's normalizePressUrl and pressInputHash (Node).
    #[test]
    fn cache_key_matches_the_web() {
        let cases = [
            (
                "https://Example.com/Pricing/?utm_source=x&b=2&a=1#top",
                "https://example.com/Pricing?a=1&b=2",
                "u_670e0e2caed67c16f85ef89c28e0f6aefdad6227",
            ),
            (
                "http://example.com:80",
                "http://example.com/",
                "u_2a1b402420ef46577471cdc7409b0fa2c6a204db",
            ),
            (
                "https://linear.app/",
                "https://linear.app/",
                "u_0d09434b854f737445057985b685eda92cdca2f0",
            ),
            (
                "https://a.com/p?q=hello world&ref=hn",
                "https://a.com/p?q=hello+world",
                "u_ea2627af4108013bf3f47632409cb57d990a3ce5",
            ),
        ];
        for (raw, norm, hash) in cases {
            let n = normalize_url(raw).unwrap();
            assert_eq!(n, norm, "{raw}");
            assert_eq!(input_hash(&n), hash, "{raw}");
        }
    }

    #[test]
    fn only_public_web_urls() {
        assert_eq!(
            check_url("linear.app/pricing").unwrap(),
            "https://linear.app/pricing"
        );
        for bad in [
            "",
            "ftp://example.com",
            "http://localhost:3000",
            "http://127.0.0.1",
            "http://10.0.0.5/admin",
            "http://169.254.169.254/latest/meta-data",
            "http://[::1]/",
            "http://[fd00::1]/",
            "http://user:pw@example.com",
            "http://intranet/",
            "http://printer.local/",
            "http://100.64.0.1/",
        ] {
            assert!(check_url(bad).is_err(), "{bad} should be refused");
        }
    }
}
