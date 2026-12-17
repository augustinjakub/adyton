mod clipboard;
mod commands;
mod crypto;
mod generator;
mod idle_lock;
mod items;
mod settings;
mod slots;
mod state;
mod strength;
mod sync_bundle;
mod sync_client;
mod sync_state;
mod types;
mod vault_file;

use state::AppState;
use std::sync::Mutex;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        // Used only from Rust (clipboard.rs); no clipboard permission for the webview
        .plugin(tauri_plugin_clipboard_manager::init())
        // setup runs once the app exists: only then is the data folder known
        .setup(|app| {
            let vault_path = app.path().app_data_dir()?.join("vault.db");

            // One shared state for the whole app. The Mutex lets only one
            // command at a time read or change it, so two IPC calls can't race.
            app.manage(Mutex::new(AppState {
                vault_path,
                unlocked: None, // every start is locked
                pending_setup: None,
                pending_recovery: None,
            }));
            // After manage(): the thread reads the state, and state() panics
            // if nothing was managed yet
            idle_lock::start_idle_watch(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::vault::get_vault_status,
            commands::vault::start_vault_setup,
            commands::vault::finish_vault_setup,
            commands::vault::unlock_vault,
            commands::vault::lock_vault,
            commands::password_change::start_password_change,
            commands::password_change::finish_password_change,
            commands::password_change::cancel_password_change,
            commands::recovery::start_recovery,
            commands::recovery::finish_recovery,
            commands::recovery::cancel_recovery,
            commands::items::create_vault_item,
            commands::items::get_vault_summaries,
            commands::items::get_vault_item_detail,
            commands::items::reveal_item_password,
            commands::items::update_vault_item,
            commands::items::toggle_favorite,
            commands::items::move_to_trash,
            commands::items::restore_from_trash,
            commands::items::delete_permanently,
            commands::generator::generate_password,
            commands::settings::get_settings,
            commands::settings::update_settings,
            commands::idle_lock::report_activity,
            commands::clipboard::copy_item_secret,
            commands::clipboard::clear_clipboard,
            commands::sync::connect_sync,
            commands::sync::get_sync_settings,
            commands::sync::disconnect_sync,
            commands::sync::sync_now,
            commands::sync::resolve_sync_conflict,
            commands::sync_join::join_sync
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
