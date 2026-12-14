// Everything the backend remembers while the app runs.
// It lives only in Rust's memory; the webview never sees this struct.
use std::path::PathBuf;
use zeroize::Zeroizing;

pub struct AppState {
    pub vault_path: PathBuf,
    // Some = unlocked. Setting it to None drops the key, which wipes it.
    pub vault_key: Option<Zeroizing<[u8; 32]>>,
}
