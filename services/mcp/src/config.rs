//! Configuration read once from the environment (DECISIONS D-01).

use std::{net::SocketAddr, time::Duration};

#[derive(Debug, Clone)]
pub struct Config {
    pub bind: SocketAddr,
    pub database_url: String,
    /// Public site that every credit link points to, e.g. https://1press.com.
    pub site_url: String,
    /// Public URL of this service, e.g. https://mcp.1press.com.
    pub public_url: String,
    /// Server-side pepper mixed into API key and token hashes.
    pub pepper: String,
    /// Internal API of the web app (taste checker at /api/mcp/check). None = built-in mock rules.
    pub internal_url: Option<String>,
    pub internal_token: Option<String>,
    /// How long press waits for the worker before returning a link to check back.
    pub press_wait: Duration,
    pub sentry_dsn: Option<String>,
    pub db_max_connections: u32,
    pub pull_flush_interval: Duration,
    pub anon_per_minute: u32,
    pub keyed_per_minute: u32,
    pub cache_ttl: Duration,
    /// The one request header holding the real client IP, set by our proxy. Defaults to
    /// fly-client-ip on Fly (FLY_APP_NAME set), otherwise none: the socket address is used.
    pub trusted_ip_header: Option<String>,
    /// HMAC secret shared with the web consent page (OAUTH_SHARED_SECRET).
    pub oauth_secret: String,
}

#[derive(Debug, thiserror::Error)]
pub enum ConfigError {
    #[error("{0} is not a valid value for {1}")]
    Invalid(String, &'static str),
    #[error("API_KEY_PEPPER must be set in production")]
    MissingPepper,
    #[error("OAUTH_SHARED_SECRET must be set in production")]
    MissingOauthSecret,
}

impl Config {
    /// Build from a lookup function so tests can pass a map instead of the process env.
    pub fn from_lookup(get: impl Fn(&str) -> Option<String>) -> Result<Self, ConfigError> {
        let port: u16 = parse(&get, "PORT", 3002)?;
        let host = get("HOST").unwrap_or_else(|| "127.0.0.1".into());
        let bind: SocketAddr = format!("{host}:{port}")
            .parse()
            .map_err(|_| ConfigError::Invalid(host.clone(), "HOST"))?;
        let production = get("APP_ENV").as_deref() == Some("production");
        let pepper = match get("API_KEY_PEPPER") {
            Some(p) if !p.is_empty() => p,
            _ if production => return Err(ConfigError::MissingPepper),
            _ => "dev-pepper-not-secret".into(),
        };
        let nonempty = |k: &str| get(k).filter(|v| !v.trim().is_empty());
        let oauth_secret = match nonempty("OAUTH_SHARED_SECRET") {
            Some(s) => s,
            None if production => return Err(ConfigError::MissingOauthSecret),
            None => "dev-oauth-secret-not-secret".into(),
        };
        Ok(Self {
            bind,
            database_url: nonempty("DATABASE_URL")
                .unwrap_or_else(|| "postgres://postgres@127.0.0.1:54322/onepress".into()),
            site_url: trim_slash(
                nonempty("SITE_URL").unwrap_or_else(|| "https://1press.com".into()),
            ),
            public_url: trim_slash(
                nonempty("PUBLIC_URL").unwrap_or_else(|| format!("http://localhost:{port}")),
            ),
            pepper,
            internal_url: nonempty("INTERNAL_API_URL").map(trim_slash),
            internal_token: nonempty("INTERNAL_API_TOKEN"),
            press_wait: Duration::from_secs(parse(&get, "PRESS_WAIT_SECS", 45)?),
            sentry_dsn: nonempty("SENTRY_DSN"),
            db_max_connections: parse(&get, "DB_MAX_CONNECTIONS", 10)?,
            pull_flush_interval: Duration::from_millis(parse(&get, "PULL_FLUSH_MS", 3000)?),
            anon_per_minute: parse(&get, "RATE_ANON_PER_MIN", 30)?,
            keyed_per_minute: parse(&get, "RATE_KEYED_PER_MIN", 600)?,
            cache_ttl: Duration::from_secs(parse(&get, "CACHE_TTL_SECS", 60)?),
            trusted_ip_header: nonempty("TRUSTED_IP_HEADER")
                .map(|h| h.trim().to_ascii_lowercase())
                .or_else(|| nonempty("FLY_APP_NAME").map(|_| "fly-client-ip".into())),
            oauth_secret,
        })
    }

    pub fn from_env() -> Result<Self, ConfigError> {
        Self::from_lookup(|k| std::env::var(k).ok())
    }
}

fn trim_slash(s: String) -> String {
    s.trim_end_matches('/').to_string()
}

fn parse<T: std::str::FromStr>(
    get: &impl Fn(&str) -> Option<String>,
    key: &'static str,
    default: T,
) -> Result<T, ConfigError> {
    match get(key) {
        None => Ok(default),
        Some(v) if v.trim().is_empty() => Ok(default),
        Some(v) => v.trim().parse().map_err(|_| ConfigError::Invalid(v, key)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn cfg(pairs: &[(&str, &str)]) -> Result<Config, ConfigError> {
        let m: HashMap<String, String> = pairs
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect();
        Config::from_lookup(|k| m.get(k).cloned())
    }

    #[test]
    fn defaults_are_local() {
        let c = cfg(&[]).unwrap();
        assert_eq!(c.bind.port(), 3002);
        assert_eq!(c.site_url, "https://1press.com");
        assert!(c.internal_url.is_none());
        assert_eq!(c.anon_per_minute, 30);
    }

    #[test]
    fn reads_values_and_trims_slashes() {
        let c = cfg(&[
            ("PORT", "8080"),
            ("HOST", "0.0.0.0"),
            ("SITE_URL", "http://localhost:3000/"),
        ])
        .unwrap();
        assert_eq!(c.bind.to_string(), "0.0.0.0:8080");
        assert_eq!(c.site_url, "http://localhost:3000");
    }

    #[test]
    fn rejects_bad_numbers() {
        assert!(matches!(
            cfg(&[("PORT", "abc")]),
            Err(ConfigError::Invalid(_, "PORT"))
        ));
    }

    #[test]
    fn production_requires_pepper() {
        assert!(matches!(
            cfg(&[("APP_ENV", "production")]),
            Err(ConfigError::MissingPepper)
        ));
        assert!(matches!(
            cfg(&[("APP_ENV", "production"), ("API_KEY_PEPPER", "x")]),
            Err(ConfigError::MissingOauthSecret)
        ));
        assert!(
            cfg(&[
                ("APP_ENV", "production"),
                ("API_KEY_PEPPER", "x"),
                ("OAUTH_SHARED_SECRET", "y")
            ])
            .is_ok()
        );
    }
}
