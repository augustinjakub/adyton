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
        exists: false, // B2: true when the vault file exists on disk
        is_unlocked: app_state.is_unlocked,
    })
}
