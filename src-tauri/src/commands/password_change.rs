// Changing the master password while unlocked. Only the Master Slot changes: the
// Vault Key, the Recovery Slot and every record stay as they are.
// Argon2id runs without the Mutex, so other commands (and the idle lock) aren't
// blocked for the second it takes.
use std::sync::Mutex;
use tauri::State;
use zeroize::Zeroizing;

use crate::commands::vault::check_new_master_password;
use crate::crypto;
use crate::slots;
use crate::state::AppState;
use crate::vault_file;

// Ok(false) = wrong current password; Ok(true) = finish may run
#[tauri::command(async)]
pub fn start_password_change(
    state: State<Mutex<AppState>>,
    current_password: String,
) -> Result<bool, String> {
    // A secret from IPC: wrapped on the first line, so this copy gets wiped
    let current_password = Zeroizing::new(current_password);

    // 1. With the lock: read the header (salt and slots, nothing secret)
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };
    let header = match &app_state.unlocked {
        Some(vault) => vault_file::read_header(&vault.connection)?,
        None => return Err("Vault is locked".to_string()),
    };
    // Released before Argon2id: other commands can run in the meantime
    drop(app_state);

    // 2. Without the lock: the slow part. The GCM tag is the password check, as in unlock
    let master_key = crypto::derive_master_key(&current_password, &header.salt)?;
    let is_correct =
        slots::unwrap_vault_key(&master_key, &header.master_slot, slots::MASTER_SLOT_LABEL).is_ok();

    // 3. With the lock again: the vault may have been locked during Argon2id
    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };
    match &mut app_state.unlocked {
        Some(vault) => vault.is_password_change_proven = is_correct,
        None => return Err("Vault is locked".to_string()),
    }
    Ok(is_correct)
}

// Err without a proven start: that's a broken flow, not a wrong answer
#[tauri::command(async)]
pub fn finish_password_change(
    state: State<Mutex<AppState>>,
    new_password: String,
) -> Result<(), String> {
    // A secret from IPC: wrapped on the first line, so this copy gets wiped
    let new_password = Zeroizing::new(new_password);
    check_new_master_password(&new_password)?;

    // Without the lock: a fresh salt, so the new Master Key shares nothing with the old one
    let mut salt = [0u8; 16];
    crypto::fill_random(&mut salt)?;
    let master_key = crypto::derive_master_key(&new_password, &salt)?;

    // With the lock: checked only now, so a lock or cancel during Argon2id is seen
    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };
    let vault = match &mut app_state.unlocked {
        Some(vault) => vault,
        None => return Err("Vault is locked".to_string()),
    };
    if !vault.is_password_change_proven {
        return Err("No password change pending".to_string());
    }

    // Wrapped inside the lock, so the Vault Key is never copied out of AppState
    let master_slot =
        slots::wrap_vault_key(&master_key, &vault.vault_key, slots::MASTER_SLOT_LABEL)?;
    vault_file::replace_master_slot(&vault.connection, &salt, &master_slot)?;
    // One proof allows one change
    vault.is_password_change_proven = false;
    Ok(())
}

#[tauri::command]
pub fn cancel_password_change(state: State<Mutex<AppState>>) -> Result<(), String> {
    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err("App state is unavailable".to_string()),
    };

    // Locked = nothing to cancel: locking already dropped the flag
    if let Some(vault) = &mut app_state.unlocked {
        vault.is_password_change_proven = false;
    }
    Ok(())
}
