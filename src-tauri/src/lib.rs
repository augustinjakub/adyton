mod commands;
mod crypto;
mod state;
mod types;

use state::AppState;
use std::sync::Mutex;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // One shared state for the whole app. The Mutex lets only one
    // command at a time read or change it, so two IPC calls can't race.
    let app_state = Mutex::new(AppState { is_unlocked: false });

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![commands::get_vault_status])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
