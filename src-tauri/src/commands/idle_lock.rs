// The idle lock's only command. The deadline itself lives in idle_lock.rs.
use std::sync::Mutex;
use std::time::SystemTime;
use tauri::State;

use crate::state::AppState;

// "The user is still here" (mouse or keyboard, at most every 5 s from the frontend).
// While locked there's nothing to do, and it's no error: a report can arrive
// just after the idle watch locked.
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
