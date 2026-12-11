//! Rate limits (section 32): a low anonymous limit per visitor, a higher limit per account or key.
//! In-memory GCRA via governor; each Fly machine enforces its own share.

use std::num::NonZeroU32;

use governor::{
    DefaultKeyedRateLimiter, Quota, RateLimiter,
    clock::{Clock, DefaultClock},
};

use crate::{error::AppError, repo::Caller, state::AppState};

pub struct Limits {
    anon: DefaultKeyedRateLimiter<String>,
    keyed: DefaultKeyedRateLimiter<String>,
    /// Per-IP buckets for endpoints anyone can hit before they have a key: MCP transport
    /// messages, OAuth registration and token calls.
    open: DefaultKeyedRateLimiter<String>,
    clock: DefaultClock,
}

/// Cells per minute per IP for open endpoints. A transport message costs 1, a token call 4,
/// a client registration 20 (so 6 registrations a minute).
pub const OPEN_PER_MINUTE: u32 = 120;

fn quota(per_minute: u32) -> Quota {
    let n = NonZeroU32::new(per_minute.max(1)).unwrap_or(NonZeroU32::MIN);
    Quota::per_minute(n).allow_burst(n)
}

impl Limits {
    pub fn new(anon_per_minute: u32, keyed_per_minute: u32) -> Self {
        Self {
            anon: RateLimiter::keyed(quota(anon_per_minute)),
            keyed: RateLimiter::keyed(quota(keyed_per_minute)),
            open: RateLimiter::keyed(quota(OPEN_PER_MINUTE)),
            clock: DefaultClock::default(),
        }
    }

    /// Ok, or the number of seconds until the next request is allowed.
    pub fn check(&self, caller: &Caller) -> Result<(), u64> {
        let (limiter, key) = match (caller.api_key_id, caller.user_id) {
            (Some(k), _) => (&self.keyed, format!("key:{k}")),
            (None, Some(u)) => (&self.keyed, format!("user:{u}")),
            _ => (
                &self.anon,
                format!(
                    "anon:{}",
                    caller.visitor_hash.as_deref().unwrap_or("unknown")
                ),
            ),
        };
        limiter
            .check_key(&key)
            .map_err(|not_until| not_until.wait_time_from(self.clock.now()).as_secs().max(1))
    }

    /// Ok, or seconds to wait. `bucket` names the endpoint group, `cost` how many cells one call
    /// takes (registration costs more than a transport message).
    pub fn check_open(&self, bucket: &str, ip: &str, cost: u32) -> Result<(), u64> {
        let n = std::num::NonZeroU32::new(cost.max(1)).unwrap_or(NonZeroU32::MIN);
        match self.open.check_key_n(&format!("{bucket}:{ip}"), n) {
            Ok(Ok(())) => Ok(()),
            Ok(Err(not_until)) => Err(not_until.wait_time_from(self.clock.now()).as_secs().max(1)),
            Err(_) => Err(60),
        }
    }

    /// Forget idle keys; call periodically.
    pub fn sweep(&self) {
        self.anon.retain_recent();
        self.keyed.retain_recent();
        self.open.retain_recent();
    }
}

pub fn check(state: &AppState, caller: &Caller) -> Result<(), AppError> {
    state
        .limits
        .check(caller)
        .map_err(|secs| AppError::RateLimited {
            retry_after_secs: secs,
        })
}

#[cfg(test)]
mod tests {
    use super::*;
    use uuid::Uuid;

    #[test]
    fn anonymous_limit_then_429() {
        let l = Limits::new(3, 100);
        let c = Caller {
            visitor_hash: Some("v1".into()),
            ..Default::default()
        };
        for _ in 0..3 {
            assert!(l.check(&c).is_ok());
        }
        let wait = l.check(&c).unwrap_err();
        assert!(wait >= 1);
        // Another visitor has their own bucket.
        let c2 = Caller {
            visitor_hash: Some("v2".into()),
            ..Default::default()
        };
        assert!(l.check(&c2).is_ok());
    }

    #[test]
    fn open_endpoints_are_limited_per_ip_and_bucket() {
        let l = Limits::new(1, 1);
        for _ in 0..6 {
            assert!(l.check_open("register", "1.1.1.1", 20).is_ok());
        }
        assert!(l.check_open("register", "1.1.1.1", 20).is_err());
        assert!(l.check_open("register", "2.2.2.2", 20).is_ok());
        assert!(l.check_open("mcp", "1.1.1.1", 1).is_ok());
    }

    #[test]
    fn keyed_callers_get_the_higher_limit() {
        let l = Limits::new(1, 5);
        let c = Caller {
            api_key_id: Some(Uuid::nil()),
            user_id: Some(Uuid::nil()),
            ..Default::default()
        };
        for _ in 0..5 {
            assert!(l.check(&c).is_ok());
        }
        assert!(l.check(&c).is_err());
    }
}
