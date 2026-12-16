// The idle lock. Rust keeps the only clock: the frontend reports activity
// (report_activity), and a background thread locks once the vault has been
// idle too long, even if the webview is frozen, throttled or hidden.
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, SystemTime};
use tauri::{AppHandle, Emitter, Manager};

use crate::clipboard;
use crate::settings::read_settings;
use crate::state::{AppState, lock_and_wipe};

// How often the thread looks: the lock comes at most this late
const CHECK_EVERY: Duration = Duration::from_secs(5);

// 0 = never. The wall clock counts sleep; setting it forward only locks early
pub fn is_idle_too_long(
    last_activity: SystemTime,
    auto_lock_minutes: u32,
    now: SystemTime,
) -> bool {
    if auto_lock_minutes == 0 {
        return false;
    }
    let limit = Duration::from_secs(auto_lock_minutes as u64 * 60);
    // Err = the clock went backwards: the time can't be trusted, so lock (fail closed)
    match now.duration_since(last_activity) {
        Ok(idle) => idle >= limit,
        Err(_) => true,
    }
}

// true = it just locked, so the caller tells the frontend
pub fn lock_if_idle(state: &Mutex<AppState>) -> bool {
    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return false,
    };
    let vault = match &app_state.unlocked {
        Some(vault) => vault,
        None => return false,
    };

    // Fail closed: settings that can't be read lock the vault instead of keeping it open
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

// Called once from setup; the thread lives as long as the app
pub fn start_idle_watch(app: AppHandle) {
    // move: the thread gets its own AppHandle, it can't borrow from setup
    thread::spawn(move || {
        loop {
            thread::sleep(CHECK_EVERY);
            let state = app.state::<Mutex<AppState>>();
            if lock_if_idle(&state) {
                // Like the Lock button; a background thread has nobody to report to
                let _ = clipboard::clear(&app);
                // The key is already gone; the event only brings up the lock screen.
                // If it fails, the next command answers "Vault is locked".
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

    // An unlocked state whose last activity was `idle_for` ago, without Tauri.
    // Without the settings table, read_settings fails (the "damaged" case).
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

    // Someone sets the clock back to keep the vault open: it locks instead (B5-1)
    #[test]
    fn a_clock_set_back_locks() {
        let last_activity = SystemTime::now();
        let clock_set_back = last_activity - minutes(60);

        assert!(is_idle_too_long(last_activity, 5, clock_set_back));
    }

    #[test]
    fn a_recent_activity_keeps_the_vault_open() {
        // No settings row: the default 5 minutes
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
