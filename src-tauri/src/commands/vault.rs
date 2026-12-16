// The vault's lifecycle: status, setup, unlock, lock.
use std::collections::HashSet;
use std::sync::Mutex;
use std::time::SystemTime;
use tauri::{AppHandle, State};
use zeroize::Zeroizing;

use crate::clipboard;
use crate::crypto;
use crate::slots;
use crate::state::{AppState, PendingSetup, UnlockedVault, lock_and_wipe};
use crate::types::{VaultStatus, WordCheck};
use crate::vault_file::{self, VaultHeader};

#[tauri::command]
pub fn get_vault_status(state: State<Mutex<AppState>>) -> Result<VaultStatus, String> {
    // lock() fails only if another command crashed while holding the lock.
    // Return an Err (the TS catch handles it) instead of crashing the app.
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };

    Ok(VaultStatus {
        exists: app_state.vault_path.exists(),
        is_unlocked: app_state.unlocked.is_some(),
    })
}

// (async): Argon2id takes a moment, so this runs off the main thread
// and the window doesn't freeze
#[tauri::command(async)]
pub fn start_vault_setup(
    state: State<Mutex<AppState>>,
    master_password: String,
) -> Result<Vec<String>, String> {
    // A secret from IPC: wrapped on the first line, so this copy gets wiped
    let master_password = Zeroizing::new(master_password);

    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };

    // Otherwise a script could call start + finish and replace the vault with an empty one
    if app_state.vault_path.exists() {
        return Err("A vault already exists".to_string());
    }
    check_new_master_password(&master_password)?;

    let mut salt = [0u8; 16];
    crypto::fill_random(&mut salt)?;
    let master_key = crypto::derive_master_key(&master_password, &salt)?;
    let entropy = crypto::generate_key()?;
    let words = crypto::entropy_to_words(&entropy)?;

    // Starting again replaces an older pending setup, which is dropped and wiped
    app_state.pending_setup = Some(PendingSetup {
        salt,
        master_key,
        entropy,
    });

    // Shown once on screen. This copy goes through serde and JS, so it can't be wiped
    Ok(words.to_vec())
}

// Ok(false) = wrong words or no setup in progress; Err = the file couldn't be written
#[tauri::command]
pub fn finish_vault_setup(
    state: State<Mutex<AppState>>,
    checks: Vec<WordCheck>,
) -> Result<bool, String> {
    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };

    let pending = match &app_state.pending_setup {
        Some(pending) => pending,
        None => return Ok(false),
    };

    let words = crypto::entropy_to_words(&pending.entropy)?;
    if !are_checks_correct(&checks, &words) {
        // The pending setup stays, so the user can try again
        return Ok(false);
    }

    let vault_key = crypto::generate_key()?;
    let recovery_key = crypto::derive_recovery_key(&pending.entropy)?;
    let header = VaultHeader {
        salt: pending.salt,
        master_slot: slots::wrap_vault_key(
            &pending.master_key,
            &vault_key,
            slots::MASTER_SLOT_LABEL,
        )?,
        recovery_slot: slots::wrap_vault_key(
            &recovery_key,
            &vault_key,
            slots::RECOVERY_SLOT_LABEL,
        )?,
    };
    let connection = vault_file::create_vault_file(&app_state.vault_path, &header)?;

    // Only now does the vault exist: unlock it and wipe the pending keys
    app_state.unlocked = Some(UnlockedVault {
        vault_key,
        connection,
        is_password_change_proven: false,
        last_activity: SystemTime::now(),
    });
    app_state.pending_setup = None;
    Ok(true)
}

// The rule for every new master password: setup, password change, recovery.
// Characters, not bytes: "ą" is one character but two bytes
pub fn check_new_master_password(password: &str) -> Result<(), String> {
    if password.chars().count() < 12 {
        return Err("Master password must be at least 12 characters".to_string());
    }
    Ok(())
}

// Exactly 3 different positions, so an empty or repeated list can't skip the check
fn are_checks_correct(checks: &[WordCheck], words: &[String]) -> bool {
    if checks.len() != 3 {
        return false;
    }

    let mut positions = HashSet::new();
    for check in checks {
        // insert returns false if the position was already there
        if !positions.insert(check.position) {
            return false;
        }
        // Bounds first: words[30] would panic
        if check.position >= words.len() {
            return false;
        }
        // trim() only borrows, and the comparison makes no lower-cased copy
        let typed_word = check.word.trim();
        if !typed_word.eq_ignore_ascii_case(&words[check.position]) {
            return false;
        }
    }
    true
}

// Ok(false) = wrong password; Err = no vault file or a damaged one.
// (async): Argon2id again, off the main thread
#[tauri::command(async)]
pub fn unlock_vault(
    state: State<Mutex<AppState>>,
    master_password: String,
) -> Result<bool, String> {
    // A secret from IPC: wrapped on the first line, so this copy gets wiped
    let master_password = Zeroizing::new(master_password);

    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };

    let connection = vault_file::open_vault_file(&app_state.vault_path)?;
    let header = vault_file::read_header(&connection)?;

    let master_key = crypto::derive_master_key(&master_password, &header.salt)?;
    // The GCM tag is the password check: a wrong password gives a wrong key,
    // and the slot doesn't open. No attempt counter: every try costs an Argon2id run.
    match slots::unwrap_vault_key(&master_key, &header.master_slot, slots::MASTER_SLOT_LABEL) {
        Ok(vault_key) => {
            // The file stays open while unlocked; item commands use it
            app_state.unlocked = Some(UnlockedVault {
                vault_key,
                connection,
                is_password_change_proven: false,
                last_activity: SystemTime::now(),
            });
            // Unlocked with the password: a recovery left half-way isn't needed
            // any more. "Unlocked" and "pending recovery" never exist together.
            app_state.pending_recovery = None;
            Ok(true)
        }
        Err(_) => Ok(false),
    }
}

#[tauri::command]
pub fn lock_vault(app: AppHandle, state: State<Mutex<AppState>>) -> Result<(), String> {
    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };

    lock_and_wipe(&mut app_state);
    // Locked either way, so a failed clear doesn't make the lock fail
    let _ = clipboard::clear(&app);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn check(position: usize, word: &str) -> WordCheck {
        WordCheck {
            position,
            word: word.to_string(),
        }
    }

    fn sample_words() -> Vec<String> {
        let mut words = Vec::new();
        for index in 0..24 {
            words.push(format!("word{index}"));
        }
        words
    }

    #[test]
    fn check_new_master_password_refuses_11_characters_even_as_22_bytes() {
        assert!(check_new_master_password(&"ą".repeat(11)).is_err());
    }

    #[test]
    fn check_new_master_password_accepts_exactly_12_characters() {
        assert!(check_new_master_password(&"a".repeat(12)).is_ok());
    }

    #[test]
    fn are_checks_correct_accepts_three_right_words_ignoring_spaces_and_case() {
        let checks = [check(0, " WORD0 "), check(5, "word5"), check(23, "Word23")];

        assert!(are_checks_correct(&checks, &sample_words()));
    }

    #[test]
    fn are_checks_correct_refuses_a_wrong_word() {
        let checks = [check(0, "word0"), check(5, "word6"), check(23, "word23")];

        assert!(!are_checks_correct(&checks, &sample_words()));
    }

    #[test]
    fn are_checks_correct_refuses_an_empty_list() {
        assert!(!are_checks_correct(&[], &sample_words()));
    }

    #[test]
    fn are_checks_correct_refuses_the_same_position_three_times() {
        let checks = [check(0, "word0"), check(0, "word0"), check(0, "word0")];

        assert!(!are_checks_correct(&checks, &sample_words()));
    }

    #[test]
    fn are_checks_correct_refuses_a_position_past_the_end_without_panicking() {
        let checks = [check(0, "word0"), check(5, "word5"), check(24, "word24")];

        assert!(!are_checks_correct(&checks, &sample_words()));
    }
}
