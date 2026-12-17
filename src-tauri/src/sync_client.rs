// The HTTP calls to the sync server. Only Rust talks to the server: the webview
// has no network permission and never sees a bundle or a request.
use std::net::Ipv4Addr;
use std::time::Duration;

use ureq::Agent;

// A sync must not wait forever on a server that doesn't answer
const TIMEOUT: Duration = Duration::from_secs(20);

const URL_RULE: &str =
    "Use an https:// address (plain http:// only on this computer or your home network)";

// https everywhere; plain http only to this computer or a private network,
// because the sync code travels in every request
pub fn check_server_url(url: &str) -> Result<(), String> {
    // "http://192.168.1.5@evil.com" would go to evil.com: no user info allowed
    if url.contains('@') {
        return Err(URL_RULE.to_string());
    }
    if url.starts_with("https://") {
        return Ok(());
    }
    let rest = match url.strip_prefix("http://") {
        Some(rest) => rest,
        None => return Err(URL_RULE.to_string()),
    };
    // The host ends at the port (:) or the path (/)
    let host = match rest.find([':', '/']) {
        Some(end) => &rest[..end],
        None => rest,
    };
    if host == "localhost" {
        return Ok(());
    }
    let address: Ipv4Addr = match host.parse() {
        Ok(address) => address,
        Err(_) => return Err(URL_RULE.to_string()),
    };
    // 127.x = this computer; 10.x, 172.16–31.x, 192.168.x = a home network (UTM: 192.168.64.x)
    if address.is_loopback() || address.is_private() {
        Ok(())
    } else {
        Err(URL_RULE.to_string())
    }
}

// `GET /vault`: the stored bundle, or None if nothing was uploaded yet
pub fn download(server_url: &str, sync_code: &str) -> Result<Option<Vec<u8>>, String> {
    let result = agent()
        .get(vault_url(server_url))
        .header("Authorization", bearer(sync_code))
        .call();
    let mut response = match result {
        Ok(response) => response,
        Err(ureq::Error::StatusCode(404)) => return Ok(None),
        Err(error) => return Err(describe(error)),
    };
    // read_to_vec stops at 10 MB (the server's upload limit), so a bad server can't fill the RAM
    match response.body_mut().read_to_vec() {
        Ok(bundle) => Ok(Some(bundle)),
        Err(error) => Err(describe(error)),
    }
}

// `PUT /vault/{version}`. Ok(false) = conflict: the server already has this version or newer.
pub fn upload(
    server_url: &str,
    sync_code: &str,
    version: u64,
    bundle: &[u8],
) -> Result<bool, String> {
    let url = format!("{}/{version}", vault_url(server_url));
    let result = agent()
        .put(url)
        .header("Authorization", bearer(sync_code))
        .send(bundle);
    match result {
        Ok(_) => Ok(true),
        Err(ureq::Error::StatusCode(409)) => Ok(false),
        Err(error) => Err(describe(error)),
    }
}

// ureq's defaults kept: on a redirect it never forwards the Authorization header
fn agent() -> Agent {
    let config = Agent::config_builder()
        .timeout_global(Some(TIMEOUT))
        .build();
    Agent::new_with_config(config)
}

fn vault_url(server_url: &str) -> String {
    format!("{}/vault", server_url.trim_end_matches('/'))
}

fn bearer(sync_code: &str) -> String {
    format!("Bearer {sync_code}")
}

// One readable message per kind of failure; the details stay out of the UI
fn describe(error: ureq::Error) -> String {
    match error {
        ureq::Error::StatusCode(401) => "The server didn't accept the sync code".to_string(),
        ureq::Error::StatusCode(413) => "The vault is too big for this server".to_string(),
        ureq::Error::StatusCode(_) => "The sync server answered with an error".to_string(),
        _ => "Could not reach the sync server".to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn https_is_always_allowed() {
        assert!(check_server_url("https://sync.example.com").is_ok());
        assert!(check_server_url("https://203.0.113.7:8443/").is_ok());
    }

    #[test]
    fn plain_http_only_to_this_computer_or_a_home_network() {
        assert!(check_server_url("http://localhost:8787").is_ok());
        assert!(check_server_url("http://127.0.0.1:8787").is_ok());
        assert!(check_server_url("http://192.168.64.1:8787").is_ok());
        assert!(check_server_url("http://10.0.0.2").is_ok());

        assert!(check_server_url("http://sync.example.com").is_err());
        assert!(check_server_url("http://203.0.113.7:8787").is_err());
        assert!(check_server_url("http://localhost.example.com").is_err());
    }

    #[test]
    fn tricks_and_other_schemes_are_refused() {
        assert!(check_server_url("http://192.168.1.5:8787@example.com/").is_err());
        assert!(check_server_url("ftp://192.168.1.5").is_err());
        assert!(check_server_url("192.168.1.5:8787").is_err());
        assert!(check_server_url("").is_err());
    }

    #[test]
    fn the_vault_url_ignores_a_trailing_slash() {
        assert_eq!(
            vault_url("http://127.0.0.1:8787/"),
            "http://127.0.0.1:8787/vault"
        );
        assert_eq!(
            vault_url("http://127.0.0.1:8787"),
            "http://127.0.0.1:8787/vault"
        );
    }
}
