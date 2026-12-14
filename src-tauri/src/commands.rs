// Every function the webview may call. One per function in vaultService.ts.
use std::sync::Mutex;
use tauri::State;

use crate::state::AppState;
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

#[tauri::command]
pub fn lock_vault(state: State<Mutex<AppState>>) -> Result<(), String> {
    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };

    // Dropping the old Some(key) wipes it (Zeroizing)
    app_state.vault_key = None;
    Ok(())
}
