// What the backend remembers while the app runs. Only Rust sees this
use rusqlite::Connection;
use std::path::PathBuf;
use std::time::SystemTime;
use zeroize::Zeroizing;

pub struct AppState {
    pub vault_path: PathBuf,
    // Some = unlocked. Setting it to None wipes the key and closes the file
    pub unlocked: Option<UnlockedVault>,
    // During onboarding, in RAM only, nothing on disk yet
    pub pending_setup: Option<PendingSetup>,
    // During recovery, not unlocked until the new master password is saved
    pub pending_recovery: Option<UnlockedVault>,
}

// Key and file in one struct, so one can't exist without the other
pub struct UnlockedVault {
    pub vault_key: Zeroizing<[u8; 32]>,
    pub connection: Connection,
    // Set after the current password was checked for a change, locking resets it
    pub is_password_change_proven: bool,
    // Wall clock, because it keeps counting while the computer sleeps (audit B5-1)
    pub last_activity: SystemTime,
}

// Every lock goes through here. Dropping the values wipes the keys
pub fn lock_and_wipe(app_state: &mut AppState) {
    app_state.unlocked = None;
    app_state.pending_setup = None;
    app_state.pending_recovery = None;
}

// No words stored, finish gets them again from the entropy
pub struct PendingSetup {
    pub salt: [u8; 16],
    pub master_key: Zeroizing<[u8; 32]>,
    pub entropy: Zeroizing<[u8; 32]>,
}
