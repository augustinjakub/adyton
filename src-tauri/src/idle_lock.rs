// Idle lock. The frontend only reports activity, a Rust thread does the locking,
// so it works even if the webview is frozen or hidden
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, SystemTime};
use tauri::{AppHandle, Emitter, Manager};

use crate::clipboard;
use crate::settings::read_settings;
use crate::state::{AppState, lock_and_wipe};

// The lock comes at most this late
const CHECK_EVERY: Duration = Duration::from_secs(5);

// 0 = never. Setting the clock forward only locks early
pub fn is_idle_too_long(
    last_activity: SystemTime,
    auto_lock_minutes: u32,
    now: SystemTime,
) -> bool {
    if auto_lock_minutes == 0 {
        return false;
    }
    let limit = Duration::from_secs(auto_lock_minutes as u64 * 60);
    // Err means the clock went backwards, so lock to be safe
    match now.duration_since(last_activity) {
        Ok(idle) => idle >= limit,
        Err(_) => true,
    }
}

// true = it just locked, the caller tells the frontend
pub fn lock_if_idle(state: &Mutex<AppState>) -> bool {
    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return false,
    };
    let vault = match &app_state.unlocked {
        Some(vault) => vault,
        None => return false,
    };

    // Settings that can't be read lock the vault (fail closed)
    let should_lock = match read_settings(&vault.connection, &vault.vault_key) {
        Ok(settings) => is_idle_too_long(
            vault.last_activity,
            settings.auto_lock_minutes,
            SystemTime::now(),
        ),
        Err(_) => true,
    };
    if should_lock {
        lock_and_wipe(&mut app_state);
    }
    should_lock
}

// Started once from setup, runs as long as the app
pub fn start_idle_watch(app: AppHandle) {
    thread::spawn(move || {
        loop {
            thread::sleep(CHECK_EVERY);
            let state = app.state::<Mutex<AppState>>();
            if lock_if_idle(&state) {
                let _ = clipboard::clear(&app);
                // The key is already gone, the event just shows the lock screen
                let _ = app.emit("vault-locked", ());
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::settings::write_settings;
    use crate::state::UnlockedVault;
    use crate::types::AppSettings;
    use crate::vault_file::CREATE_SETTINGS_TABLE;
    use rusqlite::Connection;
    use std::path::PathBuf;
    use zeroize::Zeroizing;

    const KEY: [u8; 32] = [7u8; 32];

    fn minutes(count: u64) -> Duration {
        Duration::from_secs(count * 60)
    }

    // Unlocked, last activity idle_for ago. Without the settings table it counts as damaged
    fn unlocked_state(idle_for: Duration, with_settings_table: bool) -> Mutex<AppState> {
        let connection = Connection::open_in_memory().unwrap();
        if with_settings_table {
            connection.execute(CREATE_SETTINGS_TABLE, []).unwrap();
        }
        Mutex::new(AppState {
            vault_path: PathBuf::new(),
            unlocked: Some(UnlockedVault {
                vault_key: Zeroizing::new(KEY),
                connection,
                is_password_change_proven: false,
                last_activity: SystemTime::now() - idle_for,
            }),
            pending_setup: None,
            pending_recovery: None,
        })
    }

    fn is_unlocked(state: &Mutex<AppState>) -> bool {
        state.lock().unwrap().unlocked.is_some()
    }

    #[test]
    fn is_idle_too_long_starts_at_the_limit() {
        let last_activity = SystemTime::now();

        let almost = last_activity + minutes(5) - Duration::from_secs(1);
        let exactly = last_activity + minutes(5);

        assert!(!is_idle_too_long(last_activity, 5, almost));
        assert!(is_idle_too_long(last_activity, 5, exactly));
    }

    #[test]
    fn zero_minutes_never_locks() {
        let last_activity = SystemTime::now();

        assert!(!is_idle_too_long(
            last_activity,
            0,
            last_activity + minutes(600)
        ));
    }

    // Setting the clock back to keep it open locks it instead (B5-1)
    #[test]
    fn a_clock_set_back_locks() {
        let last_activity = SystemTime::now();
        let clock_set_back = last_activity - minutes(60);

        assert!(is_idle_too_long(last_activity, 5, clock_set_back));
    }

    #[test]
    fn a_recent_activity_keeps_the_vault_open() {
        // No settings row, so the default 5 minutes
        let state = unlocked_state(minutes(4), true);

        assert!(!lock_if_idle(&state));
        assert!(is_unlocked(&state));
    }

    #[test]
    fn an_idle_vault_is_locked_and_wiped() {
        let state = unlocked_state(minutes(6), true);

        assert!(lock_if_idle(&state));
        assert!(!is_unlocked(&state));
    }

    #[test]
    fn the_saved_setting_is_used() {
        let state = unlocked_state(minutes(6), true);
        {
            let app_state = state.lock().unwrap();
            let vault = app_state.unlocked.as_ref().unwrap();
            let never = AppSettings {
                auto_lock_minutes: 0,
                clipboard_clear_seconds: 30,
            };
            write_settings(&vault.connection, &vault.vault_key, &never).unwrap();
        }

        assert!(!lock_if_idle(&state));
        assert!(is_unlocked(&state));
    }

    #[test]
    fn unreadable_settings_lock_the_vault() {
        let state = unlocked_state(Duration::ZERO, false);

        assert!(lock_if_idle(&state));
        assert!(!is_unlocked(&state));
    }

    #[test]
    fn a_locked_vault_stays_locked_without_an_error() {
        let state = unlocked_state(minutes(6), true);
        state.lock().unwrap().unlocked = None;

        assert!(!lock_if_idle(&state));
    }
}
