//! OAuth 2.1 authorization server for the MCP (P7-01, MCP authorization spec 2025-11-25).
//!
//! - Protected resource metadata (RFC 9728) and authorization server metadata (RFC 8414).
//! - Dynamic client registration (RFC 7591).
//! - Authorization code with PKCE S256 only; refresh tokens rotate on use; revocation (RFC 7009).
//! - Sign-in and consent happen on the web app: /oauth/authorize sends the browser to
//!   `{SITE_URL}/oauth/consent` with an HMAC-signed request; the web signs an approval naming
//!   the user and sends the browser back to /oauth/approve, which issues the code.
//!
//! Secrets (client secrets, codes, tokens) are stored as peppered SHA-256 hashes only.

use axum::{
    Form, Json,
    extract::{Query, State},
    http::{HeaderMap, HeaderValue, StatusCode, header},
    response::{IntoResponse, Redirect, Response},
};
use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::{
    auth::{constant_eq, hash_secret, random_token},
    state::AppState,
};

pub const SCOPES: [&str; 1] = ["read"];
pub const ACCESS_TTL_SECS: i64 = 3600;
pub const REFRESH_TTL_DAYS: i64 = 30;
pub const CODE_TTL_SECS: i64 = 600;
const REQUEST_TTL_SECS: i64 = 900;
const B64: base64::engine::GeneralPurpose = base64::engine::general_purpose::URL_SAFE_NO_PAD;

/// MCP endpoints this server protects. `/mcp` allows anonymous use; `/account/mcp` requires a token.
pub fn resources(public_url: &str) -> Vec<String> {
    vec![
        format!("{public_url}/mcp"),
        format!("{public_url}/account/mcp"),
    ]
}

pub fn resource_metadata_url(public_url: &str, path: &str) -> String {
    format!("{public_url}/.well-known/oauth-protected-resource{path}")
}

/// `WWW-Authenticate` for 401s from the MCP endpoints.
pub fn www_authenticate(public_url: &str, path: &str, error: Option<&str>) -> HeaderValue {
    let mut v = format!(
        "Bearer resource_metadata=\"{}\", scope=\"read\"",
        resource_metadata_url(public_url, path)
    );
    if let Some(e) = error {
        v.push_str(&format!(", error=\"{e}\""));
    }
    HeaderValue::from_str(&v).unwrap_or_else(|_| HeaderValue::from_static("Bearer"))
}

fn json_no_store(status: StatusCode, body: Value) -> Response {
    let mut r = (status, Json(body)).into_response();
    r.headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    r
}

fn oauth_error(status: StatusCode, error: &str, description: &str) -> Response {
    json_no_store(
        status,
        json!({ "error": error, "error_description": description }),
    )
}

// ---------------------------------------------------------------------------------------------
// Metadata

fn protected_resource(st: &AppState, resource: String) -> Response {
    let mut r = Json(json!({
        "resource": resource,
        "authorization_servers": [st.config.public_url],
        "scopes_supported": SCOPES,
        "bearer_methods_supported": ["header"],
        "resource_name": "1press",
        "resource_documentation": format!("{}/docs/mcp", st.config.site_url),
    }))
    .into_response();
    r.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=3600"),
    );
    r
}

pub async fn protected_resource_root(State(st): State<AppState>) -> Response {
    protected_resource(&st, format!("{}/mcp", st.config.public_url))
}

pub async fn protected_resource_mcp(State(st): State<AppState>) -> Response {
    protected_resource(&st, format!("{}/mcp", st.config.public_url))
}

pub async fn protected_resource_account(State(st): State<AppState>) -> Response {
    protected_resource(&st, format!("{}/account/mcp", st.config.public_url))
}

pub async fn authorization_server(State(st): State<AppState>) -> Response {
    let base = &st.config.public_url;
    let mut r = Json(json!({
        "issuer": base,
        "authorization_endpoint": format!("{base}/oauth/authorize"),
        "token_endpoint": format!("{base}/oauth/token"),
        "registration_endpoint": format!("{base}/oauth/register"),
        "revocation_endpoint": format!("{base}/oauth/revoke"),
        "scopes_supported": SCOPES,
        "response_types_supported": ["code"],
        "response_modes_supported": ["query"],
        "grant_types_supported": ["authorization_code", "refresh_token"],
        "code_challenge_methods_supported": ["S256"],
        "token_endpoint_auth_methods_supported": ["none", "client_secret_post", "client_secret_basic"],
        "revocation_endpoint_auth_methods_supported": ["none", "client_secret_post", "client_secret_basic"],
        "service_documentation": format!("{}/docs/mcp", st.config.site_url),
    }))
    .into_response();
    r.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=3600"),
    );
    r
}

// ---------------------------------------------------------------------------------------------
// Dynamic client registration

#[derive(Debug, Deserialize)]
pub struct RegisterBody {
    #[serde(default)]
    pub redirect_uris: Vec<String>,
    #[serde(default)]
    pub client_name: Option<String>,
    #[serde(default)]
    pub token_endpoint_auth_method: Option<String>,
    #[serde(default)]
    pub grant_types: Option<Vec<String>>,
    #[serde(default)]
    pub response_types: Option<Vec<String>>,
    #[serde(default)]
    pub scope: Option<String>,
}

/// Redirect URIs: https anywhere, http only on loopback, or a private-use app scheme
/// (`cursor://`, `vscode://`). Never fragments, javascript:, data: or file:.
pub fn valid_redirect_uri(raw: &str) -> bool {
    let Ok(u) = url::Url::parse(raw) else {
        return false;
    };
    if u.fragment().is_some() || raw.len() > 2000 {
        return false;
    }
    match u.scheme() {
        "https" => u.host_str().is_some(),
        "http" => matches!(
            u.host_str(),
            Some("localhost") | Some("127.0.0.1") | Some("[::1]")
        ),
        "javascript" | "data" | "file" | "blob" | "about" | "ftp" | "ws" | "wss" => false,
        s => {
            s.contains('.')
                || s.chars()
                    .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '+')
        }
    }
}

/// Per-IP limit for the open OAuth endpoints; a 429 with Retry-After in OAuth error form.
fn limited(
    st: &AppState,
    headers: &HeaderMap,
    peer: Option<std::net::IpAddr>,
    bucket: &str,
    cost: u32,
) -> Option<Response> {
    let ip = crate::auth::client_ip(headers, peer, st.config.trusted_ip_header.as_deref())
        .unwrap_or_else(|| "unknown".into());
    st.limits.check_open(bucket, &ip, cost).err().map(|secs| {
        let mut r = oauth_error(
            StatusCode::TOO_MANY_REQUESTS,
            "slow_down",
            "Too many requests. Try again shortly.",
        );
        if let Ok(v) = HeaderValue::from_str(&secs.to_string()) {
            r.headers_mut().insert(header::RETRY_AFTER, v);
        }
        r
    })
}

type Peer = Option<axum::Extension<axum::extract::ConnectInfo<std::net::SocketAddr>>>;

pub async fn register(
    State(st): State<AppState>,
    headers: HeaderMap,
    peer: Peer,
    body: Option<Json<RegisterBody>>,
) -> Response {
    if let Some(r) = limited(
        &st,
        &headers,
        peer.map(|p| (p.0).0.ip()),
        "oauth-register",
        20,
    ) {
        return r;
    }
    let Some(Json(b)) = body else {
        return oauth_error(
            StatusCode::BAD_REQUEST,
            "invalid_client_metadata",
            "Send JSON client metadata.",
        );
    };
    if b.redirect_uris.is_empty() || b.redirect_uris.len() > 10 {
        return oauth_error(
            StatusCode::BAD_REQUEST,
            "invalid_redirect_uri",
            "Register 1 to 10 redirect_uris.",
        );
    }
    if let Some(bad) = b.redirect_uris.iter().find(|u| !valid_redirect_uri(u)) {
        return oauth_error(
            StatusCode::BAD_REQUEST,
            "invalid_redirect_uri",
            &format!("Redirect URI not allowed: {bad}"),
        );
    }
    if let Some(g) = &b.grant_types
        && g.iter()
            .any(|g| g != "authorization_code" && g != "refresh_token")
    {
        return oauth_error(
            StatusCode::BAD_REQUEST,
            "invalid_client_metadata",
            "Only authorization_code and refresh_token grants are supported.",
        );
    }
    if let Some(r) = &b.response_types
        && r.iter().any(|r| r != "code")
    {
        return oauth_error(
            StatusCode::BAD_REQUEST,
            "invalid_client_metadata",
            "Only the code response type is supported.",
        );
    }
    let method = b
        .token_endpoint_auth_method
        .clone()
        .unwrap_or_else(|| "none".into());
    if !matches!(
        method.as_str(),
        "none" | "client_secret_post" | "client_secret_basic"
    ) {
        return oauth_error(
            StatusCode::BAD_REQUEST,
            "invalid_client_metadata",
            "token_endpoint_auth_method must be none, client_secret_post or client_secret_basic.",
        );
    }
    let name: String = b
        .client_name
        .clone()
        .unwrap_or_else(|| "MCP client".into())
        .chars()
        .filter(|c| !c.is_control())
        .take(80)
        .collect();
    let client_id = format!("1pc_{}", random_token(18));
    let secret = (method != "none").then(|| random_token(32));
    let res = sqlx::query(
        "insert into public.oauth_clients (client_id, client_secret_hash, name, redirect_uris) values ($1, $2, $3, $4)",
    )
    .bind(&client_id)
    .bind(secret.as_ref().map(|s| hash_secret(&st.config.pepper, s)))
    .bind(&name)
    .bind(&b.redirect_uris)
    .execute(&st.db)
    .await;
    if let Err(e) = res {
        tracing::error!(error = %e, "oauth register failed");
        return oauth_error(
            StatusCode::INTERNAL_SERVER_ERROR,
            "server_error",
            "Could not register the client.",
        );
    }
    let mut body = json!({
        "client_id": client_id,
        "client_id_issued_at": chrono::Utc::now().timestamp(),
        "client_name": name,
        "redirect_uris": b.redirect_uris,
        "grant_types": ["authorization_code", "refresh_token"],
        "response_types": ["code"],
        "token_endpoint_auth_method": method,
        "scope": "read",
    });
    if let Some(s) = secret {
        body["client_secret"] = json!(s);
        body["client_secret_expires_at"] = json!(0);
    }
    json_no_store(StatusCode::CREATED, body)
}

// ---------------------------------------------------------------------------------------------
// Signed hand-offs between this service and the web consent page

fn mac(secret: &str, payload: &str) -> String {
    // HMAC-SHA256 without an extra crate: H((K ^ opad) || H((K ^ ipad) || m)).
    let mut key = secret.as_bytes().to_vec();
    if key.len() > 64 {
        key = Sha256::digest(&key).to_vec();
    }
    key.resize(64, 0);
    let ipad: Vec<u8> = key.iter().map(|b| b ^ 0x36).collect();
    let opad: Vec<u8> = key.iter().map(|b| b ^ 0x5c).collect();
    let inner = Sha256::new()
        .chain_update(&ipad)
        .chain_update(payload.as_bytes())
        .finalize();
    let outer = Sha256::new()
        .chain_update(&opad)
        .chain_update(inner)
        .finalize();
    B64.encode(outer)
}

/// `base64url(json).base64url(hmac)`.
pub fn sign(secret: &str, value: &Value) -> String {
    let payload = B64.encode(value.to_string());
    let m = mac(secret, &payload);
    format!("{payload}.{m}")
}

/// Verify a signed value and its `exp` (unix seconds).
pub fn verify(secret: &str, token: &str) -> Option<Value> {
    let (payload, m) = token.split_once('.')?;
    if !constant_eq(&mac(secret, payload), m) {
        return None;
    }
    let v: Value = serde_json::from_slice(&B64.decode(payload).ok()?).ok()?;
    let exp = v.get("exp")?.as_i64()?;
    (exp > chrono::Utc::now().timestamp()).then_some(v)
}

// ---------------------------------------------------------------------------------------------
// Authorization endpoint

#[derive(Debug, Deserialize)]
pub struct AuthorizeParams {
    pub response_type: Option<String>,
    pub client_id: Option<String>,
    pub redirect_uri: Option<String>,
    pub code_challenge: Option<String>,
    pub code_challenge_method: Option<String>,
    pub state: Option<String>,
    pub scope: Option<String>,
    pub resource: Option<String>,
}

fn error_page(status: StatusCode, message: &str) -> Response {
    let html = format!(
        "<!doctype html><meta charset=utf-8><meta name=viewport content=\"width=device-width\"><title>1press sign-in</title>\
         <body style=\"font:16px/1.6 system-ui,sans-serif;background:#f3f2fa;color:#1c1b3a;max-width:36rem;margin:15vh auto;padding:0 24px\">\
         <h1 style=\"font-weight:500;font-size:28px\">This sign-in link does not work</h1><p>{}</p><p>Go back to your AI tool and connect 1press again.</p>",
        html_escape(message)
    );
    let mut r = (status, axum::response::Html(html)).into_response();
    r.headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    r
}

fn html_escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn redirect_with(redirect_uri: &str, params: &[(&str, &str)]) -> Response {
    let mut u = match url::Url::parse(redirect_uri) {
        Ok(u) => u,
        Err(_) => return error_page(StatusCode::BAD_REQUEST, "The redirect address is invalid."),
    };
    {
        let mut q = u.query_pairs_mut();
        for (k, v) in params {
            q.append_pair(k, v);
        }
    }
    Redirect::to(u.as_str()).into_response()
}

async fn load_client(
    st: &AppState,
    client_id: &str,
) -> Option<(String, Vec<String>, Option<String>)> {
    sqlx::query_as("select name, redirect_uris, client_secret_hash from public.oauth_clients where client_id = $1")
        .bind(client_id)
        .fetch_optional(&st.db)
        .await
        .ok()
        .flatten()
}

fn scope_ok(scope: Option<&str>) -> Option<String> {
    let s = scope.unwrap_or("read").trim();
    if s.is_empty() {
        return Some("read".into());
    }
    let parts: Vec<&str> = s.split_whitespace().collect();
    parts
        .iter()
        .all(|p| SCOPES.contains(p))
        .then(|| parts.join(" "))
}

fn resource_ok(st: &AppState, resource: Option<&str>) -> bool {
    match resource {
        None => true,
        Some(r) => {
            let r = r.trim_end_matches('/');
            r == st.config.public_url || resources(&st.config.public_url).iter().any(|x| x == r)
        }
    }
}

pub async fn authorize(State(st): State<AppState>, Query(p): Query<AuthorizeParams>) -> Response {
    let Some(client_id) = p.client_id.as_deref() else {
        return error_page(StatusCode::BAD_REQUEST, "The request names no client.");
    };
    let Some((name, uris, _)) = load_client(&st, client_id).await else {
        return error_page(
            StatusCode::BAD_REQUEST,
            "This app is not registered with 1press.",
        );
    };
    let redirect_uri = match p.redirect_uri.as_deref() {
        Some(r) if uris.iter().any(|u| u == r) => r.to_string(),
        None if uris.len() == 1 => uris[0].clone(),
        _ => {
            return error_page(
                StatusCode::BAD_REQUEST,
                "The redirect address does not match the registered app.",
            );
        }
    };
    let state = p.state.clone().unwrap_or_default();
    let fail = |error: &str, desc: &str| {
        let mut q = vec![("error", error), ("error_description", desc)];
        if !state.is_empty() {
            q.push(("state", state.as_str()));
        }
        redirect_with(&redirect_uri, &q)
    };
    if p.response_type.as_deref() != Some("code") {
        return fail(
            "unsupported_response_type",
            "Only response_type=code is supported.",
        );
    }
    let challenge = match (
        p.code_challenge.as_deref(),
        p.code_challenge_method.as_deref(),
    ) {
        (Some(c), Some("S256")) if (43..=128).contains(&c.len()) => c.to_string(),
        (Some(_), Some(_)) => {
            return fail("invalid_request", "code_challenge_method must be S256.");
        }
        _ => {
            return fail(
                "invalid_request",
                "PKCE is required: send code_challenge with method S256.",
            );
        }
    };
    let Some(scope) = scope_ok(p.scope.as_deref()) else {
        return fail("invalid_scope", "Supported scope: read.");
    };
    if !resource_ok(&st, p.resource.as_deref()) {
        return fail("invalid_target", "Unknown resource.");
    }
    let req = sign(
        &st.config.oauth_secret,
        &json!({
            "typ": "req",
            "client_id": client_id,
            "client_name": name,
            "redirect_uri": redirect_uri,
            "code_challenge": challenge,
            "scope": scope,
            "state": state,
            "resource": p.resource,
            "exp": chrono::Utc::now().timestamp() + REQUEST_TTL_SECS,
        }),
    );
    let mut consent = match url::Url::parse(&format!("{}/oauth/consent", st.config.site_url)) {
        Ok(u) => u,
        Err(_) => {
            return error_page(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Sign-in is misconfigured.",
            );
        }
    };
    consent
        .query_pairs_mut()
        .append_pair("request", &req)
        .append_pair(
            "return_to",
            &format!("{}/oauth/approve", st.config.public_url),
        );
    Redirect::to(consent.as_str()).into_response()
}

#[derive(Debug, Deserialize)]
pub struct ApproveParams {
    pub approval: Option<String>,
}

/// The web consent page sends the browser here with `approval` = sign({typ:"approval", request,
/// user_id | denied, exp}). Issues a single-use code bound to the PKCE challenge.
pub async fn approve(State(st): State<AppState>, Query(p): Query<ApproveParams>) -> Response {
    let secret = &st.config.oauth_secret;
    let Some(a) = p.approval.as_deref().and_then(|a| verify(secret, a)) else {
        return error_page(
            StatusCode::BAD_REQUEST,
            "The approval expired or was changed. Start again from your AI tool.",
        );
    };
    let Some(req) = a["request"].as_str().and_then(|r| verify(secret, r)) else {
        return error_page(
            StatusCode::BAD_REQUEST,
            "The sign-in request expired. Start again from your AI tool.",
        );
    };
    if a["typ"] != "approval" || req["typ"] != "req" {
        return error_page(
            StatusCode::BAD_REQUEST,
            "This link is not a 1press approval.",
        );
    }
    let redirect_uri = req["redirect_uri"].as_str().unwrap_or_default().to_string();
    let state = req["state"].as_str().unwrap_or_default().to_string();
    let with_state = |mut q: Vec<(&'static str, String)>| {
        if !state.is_empty() {
            q.push(("state", state.clone()));
        }
        let q: Vec<(&str, &str)> = q.iter().map(|(k, v)| (*k, v.as_str())).collect();
        redirect_with(&redirect_uri, &q)
    };
    if a["denied"] == true {
        return with_state(vec![
            ("error", "access_denied".into()),
            ("error_description", "The user did not allow access.".into()),
        ]);
    }
    let Some(user_id) = a["user_id"].as_str().and_then(|u| Uuid::parse_str(u).ok()) else {
        return error_page(StatusCode::BAD_REQUEST, "The approval names no account.");
    };
    let code = random_token(32);
    let res = sqlx::query(
        "insert into public.oauth_tokens (client_id, user_id, kind, token_hash, code_challenge, redirect_uri, scopes, expires_at)
         values ($1, $2, 'code', $3, $4, $5, $6, now() + make_interval(secs => $7))",
    )
    .bind(req["client_id"].as_str().unwrap_or_default())
    .bind(user_id)
    .bind(hash_secret(&st.config.pepper, &code))
    .bind(req["code_challenge"].as_str().unwrap_or_default())
    .bind(&redirect_uri)
    .bind(req["scope"].as_str().unwrap_or("read").split_whitespace().map(String::from).collect::<Vec<_>>())
    .bind(CODE_TTL_SECS as f64)
    .execute(&st.db)
    .await;
    if let Err(e) = res {
        tracing::error!(error = %e, "oauth code insert failed");
        return with_state(vec![
            ("error", "server_error".into()),
            ("error_description", "Could not finish sign-in.".into()),
        ]);
    }
    with_state(vec![("code", code), ("iss", st.config.public_url.clone())])
}

// ---------------------------------------------------------------------------------------------
// Token endpoint

#[derive(Debug, Deserialize)]
pub struct TokenForm {
    pub grant_type: Option<String>,
    pub code: Option<String>,
    pub redirect_uri: Option<String>,
    pub code_verifier: Option<String>,
    pub refresh_token: Option<String>,
    pub client_id: Option<String>,
    pub client_secret: Option<String>,
    pub resource: Option<String>,
    pub scope: Option<String>,
    pub token: Option<String>,
}

/// client_id, user_id, code_challenge, redirect_uri, scopes, still valid.
type CodeRow = (
    String,
    Uuid,
    Option<String>,
    Option<String>,
    Vec<String>,
    bool,
);

#[derive(Serialize)]
struct TokenResponse {
    access_token: String,
    token_type: &'static str,
    expires_in: i64,
    refresh_token: String,
    scope: String,
}

pub fn pkce_s256(verifier: &str) -> String {
    B64.encode(Sha256::digest(verifier.as_bytes()))
}

/// Client credentials from the form or HTTP Basic. Public clients send only client_id.
fn client_credentials(headers: &HeaderMap, f: &TokenForm) -> (Option<String>, Option<String>) {
    if let Some(basic) = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Basic "))
        && let Ok(raw) = base64::engine::general_purpose::STANDARD.decode(basic.trim())
        && let Ok(s) = String::from_utf8(raw)
        && let Some((id, secret)) = s.split_once(':')
    {
        let dec = |x: &str| {
            url::form_urlencoded::parse(format!("v={x}").as_bytes())
                .next()
                .map(|(_, v)| v.into_owned())
                .unwrap_or_default()
        };
        return (Some(dec(id)), Some(dec(secret)));
    }
    (f.client_id.clone(), f.client_secret.clone())
}

async fn authenticate_client(
    st: &AppState,
    headers: &HeaderMap,
    f: &TokenForm,
) -> Result<String, Response> {
    let (id, secret) = client_credentials(headers, f);
    let Some(id) = id else {
        return Err(oauth_error(
            StatusCode::UNAUTHORIZED,
            "invalid_client",
            "client_id is required.",
        ));
    };
    let Some((_, _, stored)) = load_client(st, &id).await else {
        return Err(oauth_error(
            StatusCode::UNAUTHORIZED,
            "invalid_client",
            "Unknown client.",
        ));
    };
    if let Some(stored) = stored {
        let ok = secret
            .as_deref()
            .is_some_and(|s| constant_eq(&hash_secret(&st.config.pepper, s), &stored));
        if !ok {
            return Err(oauth_error(
                StatusCode::UNAUTHORIZED,
                "invalid_client",
                "Client authentication failed.",
            ));
        }
    }
    Ok(id)
}

async fn issue(
    st: &AppState,
    client_id: &str,
    user_id: Uuid,
    scopes: &[String],
) -> Result<TokenResponse, sqlx::Error> {
    let access = random_token(32);
    let refresh = random_token(32);
    let pepper = &st.config.pepper;
    sqlx::query(
        "insert into public.oauth_tokens (client_id, user_id, kind, token_hash, scopes, expires_at) values
           ($1, $2, 'access', $3, $5, now() + make_interval(secs => $6)),
           ($1, $2, 'refresh', $4, $5, now() + make_interval(days => $7))",
    )
    .bind(client_id)
    .bind(user_id)
    .bind(hash_secret(pepper, &access))
    .bind(hash_secret(pepper, &refresh))
    .bind(scopes)
    .bind(ACCESS_TTL_SECS as f64)
    .bind(REFRESH_TTL_DAYS as i32)
    .execute(&st.db)
    .await?;
    Ok(TokenResponse {
        access_token: access,
        token_type: "Bearer",
        expires_in: ACCESS_TTL_SECS,
        refresh_token: refresh,
        scope: scopes.join(" "),
    })
}

pub async fn token(
    State(st): State<AppState>,
    headers: HeaderMap,
    peer: Peer,
    Form(f): Form<TokenForm>,
) -> Response {
    if let Some(r) = limited(&st, &headers, peer.map(|p| (p.0).0.ip()), "oauth-token", 4) {
        return r;
    }
    let client_id = match authenticate_client(&st, &headers, &f).await {
        Ok(c) => c,
        Err(r) => return r,
    };
    if !resource_ok(&st, f.resource.as_deref()) {
        return oauth_error(
            StatusCode::BAD_REQUEST,
            "invalid_target",
            "Unknown resource.",
        );
    }
    let pepper = &st.config.pepper;
    match f.grant_type.as_deref() {
        Some("authorization_code") => {
            let (Some(code), Some(verifier)) = (f.code.as_deref(), f.code_verifier.as_deref())
            else {
                return oauth_error(
                    StatusCode::BAD_REQUEST,
                    "invalid_request",
                    "code and code_verifier are required.",
                );
            };
            // Single use: the row is deleted whatever happens next.
            let row: Option<CodeRow> = match sqlx::query_as(
                "delete from public.oauth_tokens where token_hash = $1 and kind = 'code'
                 returning client_id, user_id, code_challenge, redirect_uri, scopes, expires_at > now()",
            )
            .bind(hash_secret(pepper, code))
            .fetch_optional(&st.db)
            .await
            {
                Ok(r) => r,
                Err(e) => {
                    tracing::error!(error = %e, "oauth code lookup failed");
                    return oauth_error(StatusCode::INTERNAL_SERVER_ERROR, "server_error", "Try again.");
                }
            };
            let Some((code_client, user_id, challenge, redirect, scopes, fresh)) = row else {
                return oauth_error(
                    StatusCode::BAD_REQUEST,
                    "invalid_grant",
                    "The code is invalid or was already used.",
                );
            };
            if code_client != client_id || !fresh {
                return oauth_error(
                    StatusCode::BAD_REQUEST,
                    "invalid_grant",
                    "The code is expired or belongs to another client.",
                );
            }
            if let Some(r) = f.redirect_uri.as_deref()
                && redirect.as_deref() != Some(r)
            {
                return oauth_error(
                    StatusCode::BAD_REQUEST,
                    "invalid_grant",
                    "redirect_uri does not match.",
                );
            }
            if !challenge
                .as_deref()
                .is_some_and(|c| constant_eq(&pkce_s256(verifier), c))
            {
                return oauth_error(
                    StatusCode::BAD_REQUEST,
                    "invalid_grant",
                    "PKCE verification failed.",
                );
            }
            match issue(&st, &client_id, user_id, &scopes).await {
                Ok(t) => json_no_store(StatusCode::OK, serde_json::to_value(t).unwrap_or_default()),
                Err(e) => {
                    tracing::error!(error = %e, "oauth issue failed");
                    oauth_error(
                        StatusCode::INTERNAL_SERVER_ERROR,
                        "server_error",
                        "Try again.",
                    )
                }
            }
        }
        Some("refresh_token") => {
            let Some(refresh) = f.refresh_token.as_deref() else {
                return oauth_error(
                    StatusCode::BAD_REQUEST,
                    "invalid_request",
                    "refresh_token is required.",
                );
            };
            // Rotation: the old refresh token is consumed.
            let row: Option<(String, Uuid, Vec<String>, bool)> = sqlx::query_as(
                "delete from public.oauth_tokens where token_hash = $1 and kind = 'refresh'
                 returning client_id, user_id, scopes, expires_at > now()",
            )
            .bind(hash_secret(pepper, refresh))
            .fetch_optional(&st.db)
            .await
            .unwrap_or(None);
            let Some((token_client, user_id, scopes, fresh)) = row else {
                return oauth_error(
                    StatusCode::BAD_REQUEST,
                    "invalid_grant",
                    "The refresh token is invalid.",
                );
            };
            if token_client != client_id || !fresh {
                return oauth_error(
                    StatusCode::BAD_REQUEST,
                    "invalid_grant",
                    "The refresh token is expired or belongs to another client.",
                );
            }
            let scopes = match f.scope.as_deref().and_then(|s| scope_ok(Some(s))) {
                Some(s) => {
                    let asked: Vec<String> = s.split_whitespace().map(String::from).collect();
                    if asked.iter().any(|a| !scopes.contains(a)) {
                        return oauth_error(
                            StatusCode::BAD_REQUEST,
                            "invalid_scope",
                            "Cannot widen scope on refresh.",
                        );
                    }
                    asked
                }
                None => scopes,
            };
            match issue(&st, &client_id, user_id, &scopes).await {
                Ok(t) => json_no_store(StatusCode::OK, serde_json::to_value(t).unwrap_or_default()),
                Err(e) => {
                    tracing::error!(error = %e, "oauth refresh failed");
                    oauth_error(
                        StatusCode::INTERNAL_SERVER_ERROR,
                        "server_error",
                        "Try again.",
                    )
                }
            }
        }
        _ => oauth_error(
            StatusCode::BAD_REQUEST,
            "unsupported_grant_type",
            "Use authorization_code or refresh_token.",
        ),
    }
}

/// RFC 7009: always 200 for a valid client, whether or not the token existed.
pub async fn revoke(
    State(st): State<AppState>,
    headers: HeaderMap,
    Form(f): Form<TokenForm>,
) -> Response {
    let client_id = match authenticate_client(&st, &headers, &f).await {
        Ok(c) => c,
        Err(r) => return r,
    };
    if let Some(t) = f.token.as_deref() {
        let _ = sqlx::query(
            "delete from public.oauth_tokens where token_hash = $1 and client_id = $2 and kind in ('access', 'refresh')",
        )
        .bind(hash_secret(&st.config.pepper, t))
        .bind(&client_id)
        .execute(&st.db)
        .await;
    }
    (StatusCode::OK, [(header::CACHE_CONTROL, "no-store")]).into_response()
}

/// Delete expired codes and tokens (hourly from main). Refresh tokens live 30 days.
pub async fn prune(db: &sqlx::PgPool) -> u64 {
    match sqlx::query("delete from public.oauth_tokens where expires_at < now() - interval '1 day'")
        .execute(db)
        .await
    {
        Ok(r) => r.rows_affected(),
        Err(e) => {
            tracing::warn!(error = %e, "oauth prune failed");
            0
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pkce_matches_rfc7636_example() {
        assert_eq!(
            pkce_s256("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
            "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
        );
    }

    #[test]
    fn hmac_matches_rfc4231_case_2() {
        // key "Jefe", data "what do ya want for nothing?"
        let m = mac("Jefe", "what do ya want for nothing?");
        let hex = hex::encode(B64.decode(m).unwrap());
        assert_eq!(
            hex,
            "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843"
        );
    }

    #[test]
    fn signed_values_roundtrip_and_reject_tampering() {
        let exp = chrono::Utc::now().timestamp() + 60;
        let t = sign("s", &json!({"a": 1, "exp": exp}));
        assert_eq!(verify("s", &t).unwrap()["a"], 1);
        assert!(verify("other", &t).is_none());
        let (p, m) = t.split_once('.').unwrap();
        let forged = format!(
            "{}.{m}",
            B64.encode(json!({"a": 2, "exp": exp}).to_string())
        );
        assert!(verify("s", &forged).is_none());
        assert!(verify("s", &format!("{p}.x")).is_none());
        let old = sign("s", &json!({"exp": 1}));
        assert!(verify("s", &old).is_none());
    }

    #[test]
    fn redirect_uris() {
        for ok in [
            "https://claude.ai/api/mcp/auth_callback",
            "http://localhost:6274/oauth/callback",
            "http://127.0.0.1:33418/callback",
            "cursor://anysphere.cursor-retrieval/oauth/callback",
            "vscode://vscode.mcp/callback",
        ] {
            assert!(valid_redirect_uri(ok), "{ok}");
        }
        for bad in [
            "http://evil.example.com/cb",
            "javascript:alert(1)",
            "data:text/html,hi",
            "https://x.example.com/cb#frag",
            "not a url",
            "file:///etc/passwd",
        ] {
            assert!(!valid_redirect_uri(bad), "{bad}");
        }
    }

    #[test]
    fn scopes() {
        assert_eq!(scope_ok(None).as_deref(), Some("read"));
        assert_eq!(scope_ok(Some("read")).as_deref(), Some("read"));
        assert!(scope_ok(Some("admin")).is_none());
    }
}
