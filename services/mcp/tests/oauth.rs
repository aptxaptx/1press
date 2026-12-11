//! OAuth 2.1 for the MCP (P7-01): metadata, registration, PKCE code flow through the web consent
//! hand-off, refresh rotation, revocation, and an authed MCP client calling get_my_system.

mod common;

use base64::Engine;
use rmcp::{
    ServiceExt,
    model::{CallToolRequestParams, ClientConfig},
    transport::{
        StreamableHttpClientTransport, streamable_http_client::StreamableHttpClientTransportConfig,
    },
};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};

const SAM: &str = "4b1098a3-e3ae-589d-9d46-49e126204398";

fn http() -> reqwest::Client {
    reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .unwrap()
}

fn query(url: &str) -> std::collections::HashMap<String, String> {
    url::Url::parse(url)
        .unwrap()
        .query_pairs()
        .into_owned()
        .collect()
}

#[tokio::test]
async fn metadata_and_401_challenge() {
    let st = common::state(&[]).await;
    let base = common::serve(st).await;
    let h = http();
    let prm: Value = h
        .get(format!(
            "{base}/.well-known/oauth-protected-resource/account/mcp"
        ))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(prm["resource"], "http://mcp.1press.test/account/mcp");
    assert_eq!(prm["authorization_servers"][0], "http://mcp.1press.test");
    let asm: Value = h
        .get(format!("{base}/.well-known/oauth-authorization-server"))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(asm["issuer"], "http://mcp.1press.test");
    assert_eq!(asm["code_challenge_methods_supported"], json!(["S256"]));
    assert!(
        asm["registration_endpoint"]
            .as_str()
            .unwrap()
            .ends_with("/oauth/register")
    );

    // The account endpoint challenges anonymous clients; the public one does not.
    let init = json!({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {
        "protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "t", "version": "1"}}});
    let r = h
        .post(format!("{base}/account/mcp"))
        .header("accept", "application/json, text/event-stream")
        .json(&init)
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 401);
    let wa = r.headers()["www-authenticate"].to_str().unwrap();
    assert!(wa.contains("resource_metadata=\"http://mcp.1press.test/.well-known/oauth-protected-resource/account/mcp\""), "{wa}");
    let r = h
        .post(format!("{base}/mcp"))
        .header("accept", "application/json, text/event-stream")
        .json(&init)
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 200);
}

#[tokio::test]
async fn registration_rejects_unsafe_redirects() {
    let st = common::state(&[]).await;
    let base = common::serve(st).await;
    let r = http()
        .post(format!("{base}/oauth/register"))
        .json(&json!({"redirect_uris": ["http://evil.example.com/cb"]}))
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 400);
    let b: Value = r.json().await.unwrap();
    assert_eq!(b["error"], "invalid_redirect_uri");
}

#[tokio::test]
async fn full_code_flow_with_pkce_refresh_and_revoke() {
    let st = common::state(&[]).await;
    let secret = st.config.oauth_secret.clone();
    let base = common::serve(st).await;
    let h = http();
    let redirect = "http://localhost:6274/oauth/callback";

    let reg: Value = h
        .post(format!("{base}/oauth/register"))
        .json(&json!({"redirect_uris": [redirect], "client_name": "Claude Code", "token_endpoint_auth_method": "none"}))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    let client_id = reg["client_id"].as_str().unwrap().to_string();
    assert!(reg.get("client_secret").is_none());

    let verifier = "the-code-verifier-is-long-enough-to-pass-rfc7636-rules-123";
    let challenge =
        base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(Sha256::digest(verifier));

    // Without PKCE the client is sent back with an error.
    let r = h
        .get(format!("{base}/oauth/authorize"))
        .query(&[
            ("response_type", "code"),
            ("client_id", &client_id),
            ("redirect_uri", redirect),
            ("state", "s1"),
        ])
        .send()
        .await
        .unwrap();
    let loc = r.headers()["location"].to_str().unwrap().to_string();
    assert_eq!(query(&loc)["error"], "invalid_request");
    assert_eq!(query(&loc)["state"], "s1");

    let r = h
        .get(format!("{base}/oauth/authorize"))
        .query(&[
            ("response_type", "code"),
            ("client_id", client_id.as_str()),
            ("redirect_uri", redirect),
            ("code_challenge", challenge.as_str()),
            ("code_challenge_method", "S256"),
            ("state", "xyz"),
            ("scope", "read"),
            ("resource", "http://mcp.1press.test/account/mcp"),
        ])
        .send()
        .await
        .unwrap();
    assert!(r.status().is_redirection());
    let consent = r.headers()["location"].to_str().unwrap().to_string();
    assert!(
        consent.starts_with("https://1press.test/oauth/consent?"),
        "{consent}"
    );
    let q = query(&consent);
    let request = q["request"].clone();
    assert_eq!(q["return_to"], "http://mcp.1press.test/oauth/approve");
    let req = onepress_mcp::oauth::verify(&secret, &request).unwrap();
    assert_eq!(req["client_name"], "Claude Code");

    // A forged approval is refused.
    let forged = onepress_mcp::oauth::sign(
        "wrong",
        &json!({"typ": "approval", "request": request, "user_id": SAM, "exp": 9999999999i64}),
    );
    let r = h
        .get(format!("{base}/oauth/approve"))
        .query(&[("approval", &forged)])
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 400);

    // What the web consent page does after the member clicks Allow.
    let approval = onepress_mcp::oauth::sign(
        &secret,
        &json!({"typ": "approval", "request": request, "user_id": SAM, "exp": chrono::Utc::now().timestamp() + 60}),
    );
    let r = h
        .get(format!("{base}/oauth/approve"))
        .query(&[("approval", &approval)])
        .send()
        .await
        .unwrap();
    let back = r.headers()["location"].to_str().unwrap().to_string();
    assert!(back.starts_with(redirect));
    let q = query(&back);
    assert_eq!(q["state"], "xyz");
    assert_eq!(q["iss"], "http://mcp.1press.test");
    let code = q["code"].clone();

    // Wrong verifier fails and burns the code.
    let token = |form: Vec<(&'static str, String)>| {
        let h = h.clone();
        let url = format!("{base}/oauth/token");
        async move { h.post(url).form(&form).send().await.unwrap() }
    };
    let r = token(vec![
        ("grant_type", "authorization_code".into()),
        ("code", code.clone()),
        ("redirect_uri", redirect.into()),
        ("client_id", client_id.clone()),
        (
            "code_verifier",
            "wrong-verifier-wrong-verifier-wrong-verifier-000".into(),
        ),
    ])
    .await;
    assert_eq!(r.status(), 400);
    assert_eq!(r.json::<Value>().await.unwrap()["error"], "invalid_grant");

    // Fresh code, right verifier.
    let r = h
        .get(format!("{base}/oauth/approve"))
        .query(&[(
            "approval",
            onepress_mcp::oauth::sign(
                &secret,
                &json!({"typ": "approval", "request": request, "user_id": SAM, "exp": chrono::Utc::now().timestamp() + 60}),
            ),
        )])
        .send()
        .await
        .unwrap();
    let code = query(r.headers()["location"].to_str().unwrap())["code"].clone();
    let form = vec![
        ("grant_type", "authorization_code".into()),
        ("code", code.clone()),
        ("redirect_uri", redirect.to_string()),
        ("client_id", client_id.clone()),
        ("code_verifier", verifier.to_string()),
        ("resource", "http://mcp.1press.test/account/mcp".into()),
    ];
    let r = token(form.clone()).await;
    assert_eq!(r.status(), 200);
    assert_eq!(r.headers()["cache-control"], "no-store");
    let t: Value = r.json().await.unwrap();
    assert_eq!(t["token_type"], "Bearer");
    assert_eq!(t["scope"], "read");
    let access = t["access_token"].as_str().unwrap().to_string();
    let refresh = t["refresh_token"].as_str().unwrap().to_string();
    // Codes are single use.
    assert_eq!(token(form).await.status(), 400);

    // The authed MCP client reaches the account endpoint and gets the member's own system.
    let cfg = StreamableHttpClientTransportConfig::with_uri(format!("{base}/account/mcp"))
        .auth_header(access.clone());
    let c = ClientConfig::default()
        .serve(StreamableHttpClientTransport::from_config(cfg))
        .await
        .unwrap();
    let r = c
        .call_tool(
            CallToolRequestParams::new("get_my_system")
                .with_arguments(json!({"format": "claude-md"}).as_object().cloned().unwrap()),
        )
        .await
        .unwrap();
    assert_ne!(r.is_error, Some(true));
    let s = r.structured_content.unwrap();
    assert_eq!(s["slug"], "sam-brand");
    assert!(s["credit"]["text"].as_str().unwrap().contains("1press"));
    c.cancel().await.ok();

    // Refresh rotates: the new pair works, the old refresh token does not.
    let r = token(vec![
        ("grant_type", "refresh_token".into()),
        ("refresh_token", refresh.clone()),
        ("client_id", client_id.clone()),
    ])
    .await;
    assert_eq!(r.status(), 200);
    let t2: Value = r.json().await.unwrap();
    let access2 = t2["access_token"].as_str().unwrap().to_string();
    let r = token(vec![
        ("grant_type", "refresh_token".into()),
        ("refresh_token", refresh),
        ("client_id", client_id.clone()),
    ])
    .await;
    assert_eq!(r.status(), 400);

    // Revoke the new access token: the API now refuses it.
    let r = h
        .get(format!("{base}/v1/me/system"))
        .bearer_auth(&access2)
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 200);
    let r = h
        .post(format!("{base}/oauth/revoke"))
        .form(&[
            ("token", access2.as_str()),
            ("client_id", client_id.as_str()),
        ])
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 200);
    let r = h
        .get(format!("{base}/v1/me/system"))
        .bearer_auth(&access2)
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 401);
}

#[tokio::test]
async fn confidential_clients_must_authenticate() {
    let st = common::state(&[]).await;
    let base = common::serve(st).await;
    let h = http();
    let reg: Value = h
        .post(format!("{base}/oauth/register"))
        .json(&json!({"redirect_uris": ["https://claude.ai/api/mcp/auth_callback"], "client_name": "Claude", "token_endpoint_auth_method": "client_secret_basic"}))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    let id = reg["client_id"].as_str().unwrap();
    assert!(reg["client_secret"].as_str().unwrap().len() > 20);
    let r = h
        .post(format!("{base}/oauth/token"))
        .form(&[
            ("grant_type", "refresh_token"),
            ("refresh_token", "x"),
            ("client_id", id),
        ])
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 401);
    let r = h
        .post(format!("{base}/oauth/token"))
        .basic_auth(id, reg["client_secret"].as_str())
        .form(&[("grant_type", "refresh_token"), ("refresh_token", "x")])
        .send()
        .await
        .unwrap();
    assert_eq!(
        r.status(),
        400,
        "authenticated, but the refresh token is bad"
    );
}
