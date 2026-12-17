use std::sync::{Arc, Mutex};

use axum::body::Bytes;
use axum::extract::{Path, State};
use axum::http::header::AUTHORIZATION;
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use rusqlite::Connection;
use sha2::{Digest, Sha256};

use crate::store;

pub type Db = Arc<Mutex<Connection>>;

// The app sends 32 hex characters (16 random bytes); a shorter token could be guessed
const MIN_TOKEN_LENGTH: usize = 32;

// `GET /vault`: the latest encrypted vault for this token
pub async fn download(State(db): State<Db>, headers: HeaderMap) -> Response {
    let token_hash = match token_hash(&headers) {
        Some(hash) => hash,
        None => return StatusCode::UNAUTHORIZED.into_response(),
    };
    let connection = match db.lock() {
        Ok(connection) => connection,
        Err(_) => return StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    };
    match store::read_vault(&connection, &token_hash) {
        Ok(Some(vault)) => (StatusCode::OK, vault.data).into_response(),
        Ok(None) => StatusCode::NOT_FOUND.into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

// `PUT /vault/{version}`: store a newer encrypted vault, or `409 Conflict`
pub async fn upload(
    State(db): State<Db>,
    Path(version): Path<i64>,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    let token_hash = match token_hash(&headers) {
        Some(hash) => hash,
        None => return StatusCode::UNAUTHORIZED.into_response(),
    };
    // Held until the end of the function, so the version check and the write are one step
    let connection = match db.lock() {
        Ok(connection) => connection,
        Err(_) => return StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    };
    match store::write_vault(&connection, &token_hash, version, &body) {
        Ok(true) => StatusCode::NO_CONTENT.into_response(),
        Ok(false) => StatusCode::CONFLICT.into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

// SHA-256 of the bearer token, or `None` if the header is missing or wrong
fn token_hash(headers: &HeaderMap) -> Option<[u8; 32]> {
    let value = headers.get(AUTHORIZATION)?;
    let text = value.to_str().ok()?;
    let token = text.strip_prefix("Bearer ")?;
    if token.len() < MIN_TOKEN_LENGTH {
        return None;
    }
    // Only the hash is stored: a stolen server database holds no usable token
    Some(Sha256::digest(token.as_bytes()).into())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn headers_with(authorization: &str) -> HeaderMap {
        let mut headers = HeaderMap::new();
        headers.insert(AUTHORIZATION, authorization.parse().unwrap());
        headers
    }

    #[test]
    fn token_hash_needs_a_long_bearer_token() {
        let token = "a".repeat(64);

        assert!(token_hash(&HeaderMap::new()).is_none());
        assert!(token_hash(&headers_with("Bearer short")).is_none());
        assert!(token_hash(&headers_with(&format!("Basic {token}"))).is_none());
        assert!(token_hash(&headers_with(&format!("Bearer {token}"))).is_some());
    }
}
