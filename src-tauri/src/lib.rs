mod commands;
mod crypto;
mod items;
mod slots;
mod state;
mod strength;
mod types;
mod vault_file;

use state::AppState;
use std::sync::Mutex;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        // setup runs once the app exists: only then is the data folder known
        .setup(|app| {
            let vault_path = app.path().app_data_dir()?.join("vault.db");

            // One shared state for the whole app. The Mutex lets only one
            // command at a time read or change it, so two IPC calls can't race.
            app.manage(Mutex::new(AppState {
                vault_path,
                unlocked: None, // every start is locked
                pending_setup: None,
            }));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::vault::get_vault_status,
            commands::vault::start_vault_setup,
            commands::vault::finish_vault_setup,
            commands::vault::unlock_vault,
            commands::vault::lock_vault
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
