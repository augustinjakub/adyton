// Rust copies the field itself, the value never reaches the webview
use std::sync::Mutex;
use tauri::{AppHandle, State};
use zeroize::Zeroizing;

use crate::clipboard;
use crate::commands::items::read_existing_item;
use crate::settings::read_settings;
use crate::state::AppState;

// Returns the seconds for the "clears in 30s" note
#[tauri::command]
pub fn copy_item_secret(
    app: AppHandle,
    state: State<Mutex<AppState>>,
    id: String,
    field: String,
) -> Result<u32, String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };
    let vault = match &app_state.unlocked {
        Some(vault) => vault,
        None => return Err("Vault is locked".to_string()),
    };

    let item = read_existing_item(vault, &id)?;
    // Only these two fields can be copied, and our copy gets wiped
    let value = match field.as_str() {
        "password" => Zeroizing::new(item.password.clone()),
        "username" => Zeroizing::new(item.username.clone()),
        _ => return Err("This field can't be copied".to_string()),
    };
    if value.is_empty() {
        return Err("Nothing to copy".to_string());
    }

    let settings = read_settings(&vault.connection, &vault.vault_key)?;
    clipboard::copy_and_clear_later(&app, value, settings.clipboard_clear_seconds)?;
    Ok(settings.clipboard_clear_seconds)
}

// Works while locked, the recovery screen clears the pasted words. It can only empty it
#[tauri::command]
pub fn clear_clipboard(app: AppHandle) -> Result<(), String> {
    clipboard::clear(&app)
}
