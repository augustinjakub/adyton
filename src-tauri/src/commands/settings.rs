// Both need an unlocked vault, the settings are encrypted with the Vault Key
use std::sync::Mutex;
use tauri::State;

use crate::settings::{is_allowed, read_settings, write_settings};
use crate::state::AppState;
use crate::types::AppSettings;

#[tauri::command]
pub fn get_settings(state: State<Mutex<AppState>>) -> Result<AppSettings, String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };
    let vault = match &app_state.unlocked {
        Some(vault) => vault,
        None => return Err("Vault is locked".to_string()),
    };

    read_settings(&vault.connection, &vault.vault_key)
}

// Returns what was saved, so the dialog shows what Rust stored
#[tauri::command]
pub fn update_settings(
    state: State<Mutex<AppState>>,
    settings: AppSettings,
) -> Result<AppSettings, String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };
    let vault = match &app_state.unlocked {
        Some(vault) => vault,
        None => return Err("Vault is locked".to_string()),
    };

    // A script could send 0 seconds, the dialog can't
    if !is_allowed(&settings) {
        return Err("Unsupported setting".to_string());
    }

    write_settings(&vault.connection, &vault.vault_key, &settings)?;
    Ok(settings)
}
