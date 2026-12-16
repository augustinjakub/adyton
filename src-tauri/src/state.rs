// Everything the backend remembers while the app runs.
// It lives only in Rust's memory; the webview never sees this struct.
use rusqlite::Connection;
use std::path::PathBuf;
use std::time::SystemTime;
use zeroize::Zeroizing;

pub struct AppState {
    pub vault_path: PathBuf,
    // Some = unlocked. Setting it to None wipes the key and closes the file.
    pub unlocked: Option<UnlockedVault>,
    // Between start and finish of onboarding; RAM only, nothing on disk yet
    pub pending_setup: Option<PendingSetup>,
    // Between start and finish of recovery: the Vault Key from the Recovery Slot
    // and the open file. Not active until a new master password is saved.
    pub pending_recovery: Option<UnlockedVault>,
}

// Key and file together in one Option, so "key without file" can't happen
pub struct UnlockedVault {
    pub vault_key: Zeroizing<[u8; 32]>,
    pub connection: Connection,
    // The current password was proven for a change. Inside UnlockedVault, so
    // locking (unlocked = None) resets it as well
    pub is_password_change_proven: bool,
    // The user's last sign of life (report_activity). The wall clock, because it
    // keeps counting while the computer sleeps (audit B5-1). See idle_lock.rs.
    pub last_activity: SystemTime,
}

// Every way to lock goes through here: the Lock button and the idle watch.
// Dropping the old values wipes the keys (Zeroizing) and closes the file.
pub fn lock_and_wipe(app_state: &mut AppState) {
    app_state.unlocked = None;
    app_state.pending_setup = None;
    app_state.pending_recovery = None;
}

// The words aren't stored: finish recomputes them from the entropy
pub struct PendingSetup {
    pub salt: [u8; 16],
    pub master_key: Zeroizing<[u8; 32]>,
    pub entropy: Zeroizing<[u8; 32]>,
}
