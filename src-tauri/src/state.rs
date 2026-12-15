// Everything the backend remembers while the app runs.
// It lives only in Rust's memory; the webview never sees this struct.
use rusqlite::Connection;
use std::path::PathBuf;
use zeroize::Zeroizing;

pub struct AppState {
    pub vault_path: PathBuf,
    // Some = unlocked. Setting it to None wipes the key and closes the file.
    pub unlocked: Option<UnlockedVault>,
    // Between start and finish of onboarding; RAM only, nothing on disk yet
    pub pending_setup: Option<PendingSetup>,
}

// Key and file together in one Option, so "key without file" can't happen
pub struct UnlockedVault {
    pub vault_key: Zeroizing<[u8; 32]>,
    pub connection: Connection,
}

// The words aren't stored: finish recomputes them from the entropy
pub struct PendingSetup {
    pub salt: [u8; 16],
    pub master_key: Zeroizing<[u8; 32]>,
    pub entropy: Zeroizing<[u8; 32]>,
}
