//! Read models for patterns, systems and principles. Each lookup also returns what a pull needs.

use sqlx::{FromRow, PgPool};
use uuid::Uuid;

use crate::{
    error::{AppError, AppResult},
    export::{self, Format, SystemInput},
    models::{
        AppRef, Credit, PatternDetail, PatternRef, Principle, SystemExport, SystemHit, WhyPoint,
        abs_url,
    },
    pulls::Pull,
    search::pattern_credit,
};

/// Who is asking; drives private-system access and pull attribution.
#[derive(Debug, Clone, Default)]
pub struct Caller {
    pub user_id: Option<Uuid>,
    pub api_key_id: Option<Uuid>,
    pub client: Option<String>,
    pub visitor_hash: Option<String>,
    pub scopes: Vec<String>,
}

impl Caller {
    pub fn pull(
        &self,
        item_type: &'static str,
        item_id: Uuid,
        version_id: Option<Uuid>,
        creator_id: Option<Uuid>,
        source: &'static str,
    ) -> Pull {
        Pull {
            item_type,
            item_id: Some(item_id),
            version_id,
            creator_id,
            user_id: self.user_id,
            visitor_hash: if self.user_id.is_some() {
                None
            } else {
                self.visitor_hash.clone()
            },
            source,
            client: self.client.clone(),
        }
    }
}

/// An id may be a UUID or a slug.
fn as_uuid(id: &str) -> Option<Uuid> {
    Uuid::parse_str(id.trim()).ok()
}

#[derive(FromRow)]
struct PatternRow {
    id: Uuid,
    slug: String,
    title: String,
    summary: Option<String>,
    tokens: serde_json::Value,
    prompt: String,
    prompt_variants: serde_json::Value,
    why: serde_json::Value,
    rubric: serde_json::Value,
    rubric_avg: Option<f32>,
    creator_id: Option<Uuid>,
    screen_type: Option<String>,
    platform: String,
    image_url: String,
    thumb_url: Option<String>,
    app_slug: String,
    app_name: String,
    app_category: Option<String>,
    credit_name: String,
    credit_url: String,
    claimed_by: Option<Uuid>,
    creator_handle: Option<String>,
    creator_name: Option<String>,
    pulls: i64,
}

/// Published pattern by id or slug. Returns the detail and the creator to credit the pull to.
pub async fn get_pattern(
    db: &PgPool,
    site: &str,
    id: &str,
) -> AppResult<(PatternDetail, Option<Uuid>)> {
    let row: Option<PatternRow> = sqlx::query_as(
        "select p.id, p.slug, p.title, p.summary, p.tokens, p.prompt, p.prompt_variants, p.why, p.rubric, p.rubric_avg, p.creator_id,
                s.screen_type, s.platform, s.image_url, s.thumb_url,
                a.slug as app_slug, a.name as app_name, a.category as app_category, a.credit_name, a.credit_url, a.claimed_by,
                pr.handle as creator_handle, pr.name as creator_name,
                coalesce((select pulls from public.item_stats st where st.item_type = 'pattern' and st.item_id = p.id), 0)::bigint as pulls
         from public.patterns p
         join public.screens s on s.id = p.screen_id
         join public.apps a on a.id = s.app_id
         left join public.profiles pr on pr.id = p.creator_id
         where p.status = 'published' and (p.id = $1 or p.slug = $2)",
    )
    .bind(as_uuid(id))
    .bind(id.trim())
    .fetch_optional(db)
    .await?;
    let r = row.ok_or(AppError::NotFound)?;
    let url = format!("{site}/p/{}", r.slug);
    let why = r
        .why
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|p| {
                    let point = p
                        .get("point")
                        .and_then(|x| x.as_str())
                        .or_else(|| p.as_str())?
                        .to_string();
                    let principle = p
                        .get("principle")
                        .and_then(|x| x.as_str())
                        .map(String::from);
                    let lesson_url = principle.as_ref().map(|s| format!("{site}/glossary/{s}"));
                    Some(WhyPoint {
                        point,
                        principle,
                        lesson_url,
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    let credit = pattern_credit(
        site,
        &url,
        &r.credit_name,
        &r.credit_url,
        r.creator_handle.as_deref(),
        r.creator_name.as_deref(),
    );
    let creator = r.creator_id.or(r.claimed_by);
    Ok((
        PatternDetail {
            id: r.id,
            slug: r.slug.clone(),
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
            image_url: abs_url(site, &r.image_url),
            thumbnail_url: abs_url(site, r.thumb_url.as_deref().unwrap_or(&r.image_url)),
            tokens: r.tokens,
            prompt: with_credit(&r.prompt, &credit),
            prompt_variants: r.prompt_variants,
            why,
            rubric: r.rubric,
            rubric_avg: r.rubric_avg,
            pulls: r.pulls,
            url,
            credit,
        },
        creator,
    ))
}

/// Prompts handed out carry the credit line so it travels into the user's project.
pub fn with_credit(prompt: &str, credit: &Credit) -> String {
    if prompt.contains(&credit.source) {
        prompt.to_string()
    } else {
        format!("{}\n\n{}", prompt.trim_end(), credit.text)
    }
}

#[derive(FromRow)]
struct SystemRow {
    id: Uuid,
    slug: String,
    name: String,
    description: Option<String>,
    source: String,
    owner_id: Option<Uuid>,
    creator_id: Option<Uuid>,
    app_slug: Option<String>,
    app_name: Option<String>,
    app_category: Option<String>,
    app_credit_name: Option<String>,
    app_credit_url: Option<String>,
    creator_handle: Option<String>,
    creator_name: Option<String>,
    version: Option<i32>,
    version_id: Option<Uuid>,
}

const SYSTEM_SELECT: &str = "select sy.id, sy.slug, sy.name, sy.description, sy.source, sy.owner_id, sy.creator_id,
    a.slug as app_slug, a.name as app_name, a.category as app_category, a.credit_name as app_credit_name, a.credit_url as app_credit_url,
    pr.handle as creator_handle, pr.name as creator_name, v.version, v.id as version_id
  from public.systems sy
  left join public.apps a on a.id = sy.app_id
  left join public.profiles pr on pr.id = sy.creator_id
  left join public.system_versions v on v.id = sy.current_version_id";

fn system_credit(site: &str, r: &SystemRow) -> Credit {
    let url = format!("{site}/s/{}", r.slug);
    match (&r.creator_handle, &r.app_credit_name) {
        (Some(h), _) => Credit::new(
            r.creator_name.as_deref().unwrap_or(h),
            &format!("{site}/@{h}"),
            &url,
            Some(h),
        ),
        (None, Some(name)) => {
            let mut c = Credit::new(name, r.app_credit_url.as_deref().unwrap_or(""), &url, None);
            c.text = format!("In the spirit of {name}; not affiliated. Found on 1press: {url}");
            c
        }
        (None, None) => Credit::new(&r.name, &url, &url, None),
    }
}

fn system_hit(site: &str, r: SystemRow) -> SystemHit {
    let credit = system_credit(site, &r);
    SystemHit {
        id: r.id,
        url: format!("{site}/s/{}", r.slug),
        slug: r.slug,
        name: r.name,
        description: r.description,
        source: r.source,
        app: match (r.app_slug, r.app_name) {
            (Some(slug), Some(name)) => Some(AppRef {
                url: format!("{site}/a/{slug}"),
                slug,
                name,
                category: r.app_category,
            }),
            _ => None,
        },
        version: r.version,
        credit,
    }
}

/// Public, published systems matching a query (empty query lists the best known).
pub async fn search_systems(
    db: &PgPool,
    site: &str,
    q: &str,
    limit: u32,
) -> AppResult<Vec<SystemHit>> {
    let q = crate::search::query::normalize(q);
    let rows: Vec<SystemRow> = sqlx::query_as(sqlx::AssertSqlSafe(format!(
        "{SYSTEM_SELECT}
         where sy.visibility = 'public' and sy.status = 'published' and sy.current_version_id is not null
           and ($1 = '' or (sy.name || ' ' || coalesce(sy.description, '') || ' ' || coalesce(a.name, '') || ' ' || coalesce(a.category, '') || ' ' || sy.slug) ilike '%' || $1 || '%'
                or word_similarity($1, sy.name || ' ' || coalesce(sy.description, '') || ' ' || coalesce(a.name, '')) > 0.3
                or exists (select 1 from unnest(string_to_array($1, ' ')) w where length(w) > 2 and (sy.name || ' ' || coalesce(sy.description, '') || ' ' || coalesce(a.name, '') || ' ' || coalesce(a.category, '')) ilike '%' || w || '%'))
         order by (case when $1 <> '' and (lower(sy.name) like $1 || '%' or a.slug = $1) then 0 else 1 end),
                  word_similarity($1, sy.name || ' ' || coalesce(sy.description, '') || ' ' || coalesce(a.name, '')) desc, sy.name
         limit $2"
    )))
    .bind(&q)
    .bind(limit.clamp(1, 50) as i64)
    .fetch_all(db)
    .await?;
    Ok(rows.into_iter().map(|r| system_hit(site, r)).collect())
}

#[derive(FromRow)]
struct VersionRow {
    tokens: serde_json::Value,
    rules: serde_json::Value,
    prompt: String,
}

/// A system the caller may read: public or unlisted and published, or owned by the caller.
/// Returns the export, the creator to credit and the version id.
pub async fn get_system(
    db: &PgPool,
    site: &str,
    id: &str,
    format: Format,
    caller: &Caller,
) -> AppResult<(SystemExport, Option<Uuid>)> {
    let row: Option<SystemRow> = sqlx::query_as(sqlx::AssertSqlSafe(format!(
        "{SYSTEM_SELECT}
         where (sy.id = $1 or sy.slug = $2)
           and ((sy.visibility in ('public', 'unlisted') and sy.status = 'published') or (sy.owner_id is not null and sy.owner_id = $3))"
    )))
    .bind(as_uuid(id))
    .bind(id.trim())
    .bind(caller.user_id)
    .fetch_optional(db)
    .await?;
    let r = row.ok_or(AppError::NotFound)?;
    system_export(db, site, r, format).await
}

async fn system_export(
    db: &PgPool,
    site: &str,
    r: SystemRow,
    format: Format,
) -> AppResult<(SystemExport, Option<Uuid>)> {
    let version_id = r.version_id.ok_or(AppError::NotFound)?;
    let v: VersionRow =
        sqlx::query_as("select tokens, rules, prompt from public.system_versions where id = $1")
            .bind(version_id)
            .fetch_one(db)
            .await?;
    let credit = system_credit(site, &r);
    let url = format!("{site}/s/{}", r.slug);
    let version = r.version.unwrap_or(1);
    let content = export::export(
        format,
        &SystemInput {
            name: &r.name,
            version,
            url: &url,
            tokens: &v.tokens,
            rules: &v.rules,
            prompt: &v.prompt,
            credit_text: &credit.text,
        },
    );
    let creator = r.creator_id;
    let _ = r.owner_id;
    Ok((
        SystemExport {
            id: r.id,
            slug: r.slug,
            name: r.name,
            version,
            version_id,
            format: format.as_str().into(),
            filename: format.filename().into(),
            content,
            prompt: with_credit(&v.prompt, &credit),
            rules: v.rules,
            url,
            credit,
        },
        creator,
    ))
}

/// The member's active workspace system (P7-02). None when no system is active.
pub async fn get_my_system(
    db: &PgPool,
    site: &str,
    user_id: Uuid,
    format: Format,
) -> AppResult<Option<(SystemExport, Option<Uuid>)>> {
    let row: Option<SystemRow> = sqlx::query_as(sqlx::AssertSqlSafe(format!(
        "{SYSTEM_SELECT}
         join public.workspaces w on w.active_system_id = sy.id
         where w.user_id = $1
           and (sy.owner_id = $1 or (sy.visibility in ('public', 'unlisted') and sy.status = 'published'))"
    )))
    .bind(user_id)
    .fetch_optional(db)
    .await?;
    match row {
        Some(r) => Ok(Some(system_export(db, site, r, format).await?)),
        None => Ok(None),
    }
}

#[derive(FromRow)]
struct LessonRow {
    track: String,
    slug: String,
    title: String,
    summary: String,
    body: String,
}

/// A lesson summary by slug, with up to five example patterns that cite the principle.
pub async fn get_principle(db: &PgPool, site: &str, slug: &str) -> AppResult<Principle> {
    let slug = slug.trim().to_ascii_lowercase().replace([' ', '_'], "-");
    let row: Option<LessonRow> = sqlx::query_as(
        "select track, slug, title, summary, body from public.lessons
         where status = 'published' and (slug = $1 or lower(title) = replace($1, '-', ' '))
         order by position limit 1",
    )
    .bind(&slug)
    .fetch_optional(db)
    .await?;
    let r = row.ok_or(AppError::NotFound)?;
    let examples: Vec<(String, String)> = sqlx::query_as(
        "select p.slug, p.title from public.patterns p
         where p.status = 'published' and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p.why) = 'array' then p.why else '[]'::jsonb end) w where w->>'principle' = $1)
         order by p.featured_at desc nulls last, p.rubric_avg desc nulls last limit 5",
    )
    .bind(&r.slug)
    .fetch_all(db)
    .await?;
    let url = format!("{site}/learn/{}/{}", r.track, r.slug);
    let body: String = r.body.chars().take(4000).collect();
    Ok(Principle {
        credit: Credit::new("1press Learn", &format!("{site}/learn"), &url, None),
        examples: examples
            .into_iter()
            .map(|(s, t)| PatternRef {
                url: format!("{site}/p/{s}"),
                slug: s,
                title: t,
            })
            .collect(),
        slug: r.slug,
        track: r.track,
        title: r.title,
        summary: r.summary,
        body,
        url,
    })
}
