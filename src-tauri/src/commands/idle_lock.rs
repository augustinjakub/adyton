use std::sync::Mutex;
use std::time::SystemTime;
use tauri::State;

use crate::state::AppState;

// The user is still here. Not an error while locked, a report can arrive right after the lock
#[tauri::command]
pub fn report_activity(state: State<Mutex<AppState>>) -> Result<(), String> {
    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };

    if let Some(vault) = &mut app_state.unlocked {
        vault.last_activity = SystemTime::now();
    }
    Ok(())
}
