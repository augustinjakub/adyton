// The app settings. Both commands need an unlocked vault: the settings are
// stored encrypted with the Vault Key (settings.rs).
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

// Returns what was saved, so the dialog shows exactly what Rust stored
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

    // The dialog offers only allowed values, but a script could send 0 seconds
    if !is_allowed(&settings) {
        return Err("Unsupported setting".to_string());
    }

    write_settings(&vault.connection, &vault.vault_key, &settings)?;
    Ok(settings)
}
