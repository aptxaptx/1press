//! Caller identity: API keys (hashed, prefix lookup), OAuth access tokens, anonymous visitors.

use axum::http::{HeaderMap, header};
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;
use uuid::Uuid;

use crate::{error::AppError, pulls::client_id, repo::Caller, state::AppState};

pub const KEY_PREFIX: &str = "1p_";

/// SHA-256 of pepper + secret, hex encoded. Secrets are never stored.
pub fn hash_secret(pepper: &str, secret: &str) -> String {
    let mut h = Sha256::new();
    h.update(pepper.as_bytes());
    h.update(b":");
    h.update(secret.as_bytes());
    hex::encode(h.finalize())
}

/// Random URL-safe token of `bytes` random bytes.
pub fn random_token(bytes: usize) -> String {
    use base64::Engine;
    let mut b = vec![0u8; bytes];
    getrandom::fill(&mut b).expect("os randomness");
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(b)
}

/// New API key: (full key shown once, prefix for lookup, hash to store).
/// Format: 1p_<8 char prefix>_<secret>.
pub fn new_api_key(pepper: &str) -> (String, String, String) {
    let prefix: String = random_token(9)
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .take(8)
        .collect();
    let prefix = if prefix.len() < 8 {
        format!("{prefix:0<8}")
    } else {
        prefix
    };
    let secret = random_token(24);
    let full = format!("{KEY_PREFIX}{prefix}_{secret}");
    (full, prefix, hash_secret(pepper, &secret))
}

/// Split "1p_<prefix>_<secret>"; None when malformed.
pub fn parse_api_key(key: &str) -> Option<(&str, &str)> {
    let rest = key.strip_prefix(KEY_PREFIX)?;
    let (prefix, secret) = rest.split_at_checked(8)?;
    let secret = secret.strip_prefix('_')?;
    if prefix.chars().all(|c| c.is_ascii_alphanumeric()) && secret.len() >= 16 {
        Some((prefix, secret))
    } else {
        None
    }
}

pub fn constant_eq(a: &str, b: &str) -> bool {
    a.len() == b.len() && bool::from(a.as_bytes().ct_eq(b.as_bytes()))
}

fn bearer(headers: &HeaderMap) -> Option<String> {
    if let Some(v) = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
    {
        let v = v.trim();
        if let Some(t) = v
            .strip_prefix("Bearer ")
            .or_else(|| v.strip_prefix("bearer "))
        {
            return Some(t.trim().to_string());
        }
    }
    headers
        .get("x-api-key")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_string())
}

/// Client IP. Only the one header our own proxy sets is trusted (TRUSTED_IP_HEADER, Fly-Client-IP
/// on Fly); anything else a caller sends, like X-Forwarded-For, could be forged to dodge limits.
pub fn client_ip(
    headers: &HeaderMap,
    peer: Option<std::net::IpAddr>,
    trusted: Option<&str>,
) -> Option<String> {
    if let Some(h) = trusted
        && let Some(v) = headers.get(h).and_then(|v| v.to_str().ok())
        && let Some(first) = v.split(',').next()
        && !first.trim().is_empty()
    {
        return Some(first.trim().to_string());
    }
    peer.map(|p| p.to_string())
}

/// Daily-rotating anonymous visitor hash; no raw IPs are stored.
pub fn visitor_hash(pepper: &str, ip: &str) -> String {
    let day = chrono::Utc::now().format("%Y-%m-%d");
    hash_secret(pepper, &format!("visitor:{day}:{ip}"))[..32].to_string()
}

/// Resolve the caller. A present but invalid credential is an error, never silently anonymous.
pub async fn resolve(
    state: &AppState,
    headers: &HeaderMap,
    peer: Option<std::net::IpAddr>,
    client_hint: Option<&str>,
) -> Result<Caller, AppError> {
    let ua = headers
        .get(header::USER_AGENT)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    let client = client_hint.and_then(client_id).or_else(|| client_id(ua));
    let ip = client_ip(headers, peer, state.config.trusted_ip_header.as_deref());
    let mut caller = Caller {
        client,
        visitor_hash: ip
            .as_deref()
            .map(|ip| visitor_hash(&state.config.pepper, ip)),
        ..Default::default()
    };
    let Some(token) = bearer(headers) else {
        return Ok(caller);
    };
    if token.starts_with(KEY_PREFIX) {
        let (prefix, secret) = parse_api_key(&token).ok_or(AppError::Unauthorized)?;
        let row: Option<(Uuid, Uuid, String, Vec<String>)> = sqlx::query_as(
            "select id, user_id, secret_hash, scopes from public.api_keys
             where prefix = $1 and revoked_at is null and (expires_at is null or expires_at > now())",
        )
        .bind(prefix)
        .fetch_optional(&state.db)
        .await?;
        let (id, user_id, stored, scopes) = row.ok_or(AppError::Unauthorized)?;
        if !constant_eq(&hash_secret(&state.config.pepper, secret), &stored) {
            return Err(AppError::Unauthorized);
        }
        let db = state.db.clone();
        tokio::spawn(async move {
            let _ = sqlx::query("update public.api_keys set last_used_at = now() where id = $1 and (last_used_at is null or last_used_at < now() - interval '1 minute')")
                .bind(id)
                .execute(&db)
                .await;
        });
        caller.user_id = Some(user_id);
        caller.api_key_id = Some(id);
        caller.scopes = scopes;
        return Ok(caller);
    }
    // OAuth access token (P7-01).
    let hash = hash_secret(&state.config.pepper, &token);
    let row: Option<(Uuid, Vec<String>, String)> = sqlx::query_as(
        "select t.user_id, t.scopes, c.name from public.oauth_tokens t join public.oauth_clients c on c.client_id = t.client_id
         where t.token_hash = $1 and t.kind = 'access' and t.expires_at > now()",
    )
    .bind(&hash)
    .fetch_optional(&state.db)
    .await?;
    let (user_id, scopes, oauth_client) = row.ok_or(AppError::Unauthorized)?;
    caller.user_id = Some(user_id);
    caller.scopes = scopes;
    if caller.client.is_none() {
        caller.client = client_id(&oauth_client);
    }
    Ok(caller)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn api_key_roundtrip() {
        let (full, prefix, hash) = new_api_key("pep");
        assert!(full.starts_with("1p_"));
        let (p, s) = parse_api_key(&full).unwrap();
        assert_eq!(p, prefix);
        assert!(constant_eq(&hash_secret("pep", s), &hash));
        assert!(!constant_eq(&hash_secret("other", s), &hash));
    }

    #[test]
    fn malformed_keys_rejected() {
        assert!(parse_api_key("1p_short").is_none());
        assert!(parse_api_key("sk_abcdefgh_0123456789abcdef").is_none());
        assert!(parse_api_key("1p_abcdefgh-0123456789abcdef").is_none());
        assert!(parse_api_key("1p_abcd!fgh_0123456789abcdef").is_none());
        assert!(parse_api_key("1p_abcdefgh_0123456789abcdef").is_some());
    }

    #[test]
    fn hashing_is_peppered_and_stable() {
        assert_eq!(hash_secret("a", "b"), hash_secret("a", "b"));
        assert_ne!(hash_secret("a", "b"), hash_secret("c", "b"));
        assert_eq!(hash_secret("a", "b").len(), 64);
    }

    #[test]
    fn client_ip_trusts_only_the_proxy_header() {
        let peer: std::net::IpAddr = "10.0.0.9".parse().unwrap();
        let mut h = HeaderMap::new();
        h.insert("x-forwarded-for", "1.1.1.1, 2.2.2.2".parse().unwrap());
        assert_eq!(client_ip(&h, Some(peer), None).as_deref(), Some("10.0.0.9"));
        assert_eq!(
            client_ip(&h, Some(peer), Some("fly-client-ip")).as_deref(),
            Some("10.0.0.9")
        );
        h.insert("fly-client-ip", "3.3.3.3".parse().unwrap());
        assert_eq!(
            client_ip(&h, Some(peer), Some("fly-client-ip")).as_deref(),
            Some("3.3.3.3")
        );
        assert_eq!(client_ip(&h, Some(peer), None).as_deref(), Some("10.0.0.9"));
    }

    #[test]
    fn visitor_hash_hides_ip() {
        let v = visitor_hash("p", "1.2.3.4");
        assert_eq!(v.len(), 32);
        assert!(!v.contains("1.2.3.4"));
    }
}
