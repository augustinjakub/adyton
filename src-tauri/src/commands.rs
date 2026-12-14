// Every function the webview may call. One per function in vaultService.ts.
use std::sync::Mutex;
use tauri::State;
use zeroize::Zeroizing;

use crate::crypto;
use crate::state::{AppState, PendingSetup};
use crate::types::VaultStatus;

#[tauri::command]
pub fn get_vault_status(state: State<Mutex<AppState>>) -> Result<VaultStatus, String> {
    // lock() fails only if another command crashed while holding the lock.
    // Return an Err (the TS catch handles it) instead of crashing the app.
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };

    Ok(VaultStatus {
        exists: app_state.vault_path.exists(),
        is_unlocked: app_state.vault_key.is_some(),
    })
}

// (async): Argon2id takes a moment, so this runs off the main thread
// and the window doesn't freeze
#[tauri::command(async)]
pub fn start_vault_setup(
    state: State<Mutex<AppState>>,
    master_password: String,
) -> Result<Vec<String>, String> {
    // A secret from IPC: wrapped on the first line, so this copy gets wiped
    let master_password = Zeroizing::new(master_password);

    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };

    // Otherwise a script could call start + finish and replace the vault with an empty one
    if app_state.vault_path.exists() {
        return Err("A vault already exists".to_string());
    }
    // Characters, not bytes: "ą" is one character but two bytes
    if master_password.chars().count() < 12 {
        return Err("Master password must be at least 12 characters".to_string());
    }

    let mut salt = [0u8; 16];
    crypto::fill_random(&mut salt)?;
    let master_key = crypto::derive_master_key(&master_password, &salt)?;
    let entropy = crypto::generate_key()?;
    let words = crypto::entropy_to_words(&entropy)?;

    // Starting again replaces an older pending setup, which is dropped and wiped
    app_state.pending_setup = Some(PendingSetup {
        salt,
        master_key,
        entropy,
    });

    // Shown once on screen. This copy goes through serde and JS, so it can't be wiped
    Ok(words.to_vec())
}

#[tauri::command]
pub fn lock_vault(state: State<Mutex<AppState>>) -> Result<(), String> {
    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };

    // Dropping the old values wipes them (Zeroizing): every secret goes
    app_state.vault_key = None;
    app_state.pending_setup = None;
    Ok(())
}
