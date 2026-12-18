// Recovery. The 24 words open the Recovery Slot, then a new password replaces
// the Master Slot. The words keep working afterwards
use std::sync::Mutex;
use std::time::SystemTime;
use tauri::State;
use zeroize::Zeroizing;

use crate::commands::vault::check_new_master_password;
use crate::crypto;
use crate::slots;
use crate::state::{AppState, UnlockedVault};
use crate::vault_file;

// Ok(false) = wrong words, Err = no or damaged vault file. HKDF is fast, so no async
#[tauri::command]
pub fn start_recovery(state: State<Mutex<AppState>>, words: Vec<String>) -> Result<bool, String> {
    // Wrap it right away so this copy gets wiped
    let words = Zeroizing::new(words);

    // Count and checksum first, so a typo is refused before touching the disk
    let entropy = match crypto::words_to_entropy(&words) {
        Ok(entropy) => entropy,
        Err(_) => return Ok(false),
    };
    let recovery_key = crypto::derive_recovery_key(&entropy)?;

    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };
    let connection = vault_file::open_vault_file(&app_state.vault_path)?;
    let header = vault_file::read_header(&connection)?;

    match slots::unwrap_vault_key(
        &recovery_key,
        &header.recovery_slot,
        slots::RECOVERY_SLOT_LABEL,
    ) {
        Ok(vault_key) => {
            // Not unlocked until a new password is saved
            app_state.pending_recovery = Some(UnlockedVault {
                vault_key,
                connection,
                is_password_change_proven: false,
                last_activity: SystemTime::now(),
            });
            Ok(true)
        }
        // Valid words, but from another vault
        Err(_) => Ok(false),
    }
}

// Err without a pending recovery, that's a broken flow
#[tauri::command(async)]
pub fn finish_recovery(
    state: State<Mutex<AppState>>,
    new_master_password: String,
) -> Result<(), String> {
    // Wrap it right away so this copy gets wiped
    let new_master_password = Zeroizing::new(new_master_password);
    check_new_master_password(&new_master_password)?;

    // Without the lock, with a fresh salt
    let mut salt = [0u8; 16];
    crypto::fill_random(&mut salt)?;
    let master_key = crypto::derive_master_key(&new_master_password, &salt)?;

    // Checked only now, so a cancel during Argon2id is noticed
    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };
    let pending = match &app_state.pending_recovery {
        Some(pending) => pending,
        None => return Err("No recovery in progress".to_string()),
    };

    let master_slot =
        slots::wrap_vault_key(&master_key, &pending.vault_key, slots::MASTER_SLOT_LABEL)?;
    vault_file::replace_master_slot(&pending.connection, &salt, &master_slot)?;

    // Typing the new password wasn't idle time
    if let Some(pending) = &mut app_state.pending_recovery {
        pending.last_activity = SystemTime::now();
    }
    // take() moves it out and leaves None, so the key is only in one place
    app_state.unlocked = app_state.pending_recovery.take();
    Ok(())
}

#[tauri::command]
pub fn cancel_recovery(state: State<Mutex<AppState>>) -> Result<(), String> {
    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };

    // Dropping it wipes the key and closes the file
    app_state.pending_recovery = None;
    Ok(())
}
