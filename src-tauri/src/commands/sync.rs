// Sync: connect this vault to a server, sync, resolve a conflict, disconnect.
// Network calls never run while the Mutex is held, so a slow server can't
// block the other commands (or the idle lock). Each helper below takes the
// lock for one short step and releases it when it returns.
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::State;

use crate::state::{AppState, UnlockedVault};
use crate::sync_bundle::{self, BundleHeader};
use crate::sync_client;
use crate::sync_state::{self, SyncState};
use crate::types::SyncSettings;
use crate::vault_file;

// What sync_now and resolve_sync_conflict report to the UI
const UPLOADED: &str = "uploaded";
const DOWNLOADED: &str = "downloaded";
const UP_TO_DATE: &str = "upToDate";
const CONFLICT: &str = "conflict";

const LOCKED: &str = "Vault is locked";
const UNAVAILABLE: &str = "App state is unavailable";
const REPLACE_FAILED: &str = "Could not replace the vault file";

// A bundle ready to upload: its version, and the hash of exactly the file bytes inside it
struct SealedVault {
    version: u64,
    bundle: Vec<u8>,
    file_hash: [u8; 32],
}

// Returns the new sync code: Settings shows it so other devices can join
#[tauri::command(async)]
pub fn connect_sync(state: State<Mutex<AppState>>, server_url: String) -> Result<String, String> {
    let server_url = server_url.trim().to_string();
    sync_client::check_server_url(&server_url)?;
    // A second connect would replace the code the other devices use
    if is_connected(&state)? {
        return Err("This vault is already connected to a server".to_string());
    }

    let sealed = seal_with_lock(&state, 1)?;
    // Only carries the server and the code: upload saves the real state,
    // and only after the server stored version 1
    let new_connection = SyncState {
        server_url,
        sync_code: sync_state::new_sync_code()?,
        last_version: 0,
        last_file_hash: [0u8; 32],
    };
    // A brand-new code has nothing on the server, so a conflict means something is wrong
    if upload(&state, &new_connection, &sealed)? == CONFLICT {
        return Err("The server refused the first upload".to_string());
    }
    Ok(new_connection.sync_code.clone())
}

// None = this device isn't connected
#[tauri::command]
pub fn get_sync_settings(state: State<Mutex<AppState>>) -> Result<Option<SyncSettings>, String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err(UNAVAILABLE.to_string()),
    };
    let vault = unlocked_vault(&app_state)?;

    let state_path = sync_state::sync_state_path(&app_state.vault_path);
    let saved = match sync_state::read_sync_state(&state_path, &vault.vault_key)? {
        Some(saved) => saved,
        None => return Ok(None),
    };
    // clone(): SyncState wipes itself on drop, so its fields can't be moved out
    Ok(Some(SyncSettings {
        server_url: saved.server_url.clone(),
        sync_code: saved.sync_code.clone(),
    }))
}

// Forgets the server on this device. The server keeps its encrypted copy.
#[tauri::command]
pub fn disconnect_sync(state: State<Mutex<AppState>>) -> Result<(), String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err(UNAVAILABLE.to_string()),
    };
    unlocked_vault(&app_state)?;

    sync_state::delete_sync_state(&sync_state::sync_state_path(&app_state.vault_path))
}

// The Sync button: upload, download, nothing to do, or "conflict" (the UI then asks)
#[tauri::command(async)]
pub fn sync_now(state: State<Mutex<AppState>>) -> Result<String, String> {
    let saved = read_saved_state(&state)?;
    let sealed = seal_with_lock(&state, saved.last_version + 1)?;

    // Changed on this device since the last sync: upload it
    if sealed.file_hash != saved.last_file_hash {
        return upload(&state, &saved, &sealed);
    }
    // Unchanged here: take the server's copy if it's newer
    match sync_client::download(&saved.server_url, &saved.sync_code)? {
        Some(bundle) => apply_download(&state, &saved, &bundle, false),
        // The server lost its copy (e.g. it was reset): put this one back
        None => upload(&state, &saved, &sealed),
    }
}

// After "conflict": keep = "thisDevice" (upload ours) or "server" (download theirs)
#[tauri::command(async)]
pub fn resolve_sync_conflict(
    state: State<Mutex<AppState>>,
    keep: String,
) -> Result<String, String> {
    if keep != "server" && keep != "thisDevice" {
        return Err("Unknown choice".to_string());
    }
    let saved = read_saved_state(&state)?;
    let bundle = match sync_client::download(&saved.server_url, &saved.sync_code)? {
        Some(bundle) => bundle,
        // Only if the server was wiped since "conflict": the next Sync uploads again
        None => return Err("The server has no copy any more. Press Sync again".to_string()),
    };

    if keep == "server" {
        return apply_download(&state, &saved, &bundle, true);
    }
    // This device: right after the newest version either side has seen
    let server_version = checked_version(&state, &bundle)?;
    let next_version = server_version.max(saved.last_version) + 1;
    let sealed = seal_with_lock(&state, next_version)?;
    upload(&state, &saved, &sealed)
}

fn unlocked_vault(app_state: &AppState) -> Result<&UnlockedVault, String> {
    match &app_state.unlocked {
        Some(vault) => Ok(vault),
        None => Err(LOCKED.to_string()),
    }
}

fn is_connected(state: &Mutex<AppState>) -> Result<bool, String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err(UNAVAILABLE.to_string()),
    };
    Ok(sync_state::sync_state_path(&app_state.vault_path).exists())
}

fn read_saved_state(state: &Mutex<AppState>) -> Result<SyncState, String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err(UNAVAILABLE.to_string()),
    };
    let vault = unlocked_vault(&app_state)?;

    let state_path = sync_state::sync_state_path(&app_state.vault_path);
    match sync_state::read_sync_state(&state_path, &vault.vault_key)? {
        Some(saved) => Ok(saved),
        None => Err("This vault isn't connected to a sync server".to_string()),
    }
}

fn seal_with_lock(state: &Mutex<AppState>, version: u64) -> Result<SealedVault, String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err(UNAVAILABLE.to_string()),
    };
    let vault = unlocked_vault(&app_state)?;
    seal_current_vault(vault, &app_state.vault_path, version)
}

// The version inside a downloaded bundle, checked by its GCM tag
fn checked_version(state: &Mutex<AppState>, bundle: &[u8]) -> Result<u64, String> {
    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err(UNAVAILABLE.to_string()),
    };
    let vault = unlocked_vault(&app_state)?;
    let opened = sync_bundle::open_bundle(&vault.vault_key, bundle)?;
    Ok(opened.header.version)
}

// The network part runs without the lock; only the save takes it
fn upload(
    state: &Mutex<AppState>,
    saved: &SyncState,
    sealed: &SealedVault,
) -> Result<String, String> {
    let is_stored = sync_client::upload(
        &saved.server_url,
        &saved.sync_code,
        sealed.version,
        &sealed.bundle,
    )?;
    if !is_stored {
        return Ok(CONFLICT.to_string());
    }

    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err(UNAVAILABLE.to_string()),
    };
    save_synced(&app_state, saved, sealed.version, sealed.file_hash)?;
    Ok(UPLOADED.to_string())
}

// keep_server = the user chose the server's copy, so local changes may be dropped
fn apply_download(
    state: &Mutex<AppState>,
    saved: &SyncState,
    bundle: &[u8],
    keep_server: bool,
) -> Result<String, String> {
    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err(UNAVAILABLE.to_string()),
    };
    let vault = unlocked_vault(&app_state)?;
    // The GCM tag checks the version, the header and the file together
    let opened = sync_bundle::open_bundle(&vault.vault_key, bundle)?;
    let version = opened.header.version;

    // Never back to an older vault than this device has seen (a rollback by the server)
    if version < saved.last_version {
        return Err(
            "The server sent an older vault than this device already had. Nothing was changed."
                .to_string(),
        );
    }
    if !keep_server {
        if version == saved.last_version {
            return Ok(UP_TO_DATE.to_string());
        }
        // Edited here while the download ran: both sides changed after all
        if file_hash(&app_state.vault_path)? != saved.last_file_hash {
            return Ok(CONFLICT.to_string());
        }
    }

    replace_vault_file(&mut app_state, &opened.vault_file)?;
    let new_hash: [u8; 32] = Sha256::digest(opened.vault_file.as_slice()).into();
    save_synced(&app_state, saved, version, new_hash)?;
    Ok(DOWNLOADED.to_string())
}

// Remembers what this device and the server now have in common
fn save_synced(
    app_state: &AppState,
    saved: &SyncState,
    version: u64,
    file_hash: [u8; 32],
) -> Result<(), String> {
    let vault = unlocked_vault(app_state)?;
    let updated = SyncState {
        server_url: saved.server_url.clone(),
        sync_code: saved.sync_code.clone(),
        last_version: version,
        last_file_hash: file_hash,
    };
    let state_path = sync_state::sync_state_path(&app_state.vault_path);
    sync_state::write_sync_state(&state_path, &vault.vault_key, &updated)
}

// Makes a downloaded file this device's vault.db. Same vault, so the Vault Key stays.
fn replace_vault_file(app_state: &mut AppState, new_file: &[u8]) -> Result<(), String> {
    let vault_path = app_state.vault_path.clone();
    let temp_path = write_checked_temp(&vault_path, new_file)?;

    // Closed first: Windows can't replace a file that is still open
    let old_vault = match app_state.unlocked.take() {
        Some(vault) => vault,
        None => return Err(LOCKED.to_string()),
    };
    drop(old_vault.connection);
    // rename is all or nothing: there's always the whole old or the whole new file
    let renamed = fs::rename(&temp_path, &vault_path);

    // Reopened either way: the new file, or the old one if the rename failed.
    // If even that fails, the vault stays locked and the key is wiped (fail closed).
    let connection = vault_file::open_vault_file(&vault_path)?;
    app_state.unlocked = Some(UnlockedVault {
        vault_key: old_vault.vault_key,
        connection,
        is_password_change_proven: false,
        last_activity: old_vault.last_activity,
    });
    match renamed {
        Ok(()) => Ok(()),
        Err(_) => Err(REPLACE_FAILED.to_string()),
    }
}

// Writes a downloaded vault next to vault.db and checks it really is a vault,
// before the real file is touched. Returns the temp file's path.
pub fn write_checked_temp(vault_path: &Path, new_file: &[u8]) -> Result<PathBuf, String> {
    let temp_path = vault_path.with_file_name("vault.db.download");
    // On a new device the app data folder doesn't exist yet
    let folder = match vault_path.parent() {
        Some(folder) => folder,
        None => return Err(REPLACE_FAILED.to_string()),
    };
    if fs::create_dir_all(folder).is_err() {
        return Err(REPLACE_FAILED.to_string());
    }
    if fs::write(&temp_path, new_file).is_err() {
        return Err(REPLACE_FAILED.to_string());
    }
    let is_vault = match vault_file::open_vault_file(&temp_path) {
        Ok(connection) => vault_file::read_header(&connection).is_ok(),
        Err(_) => false,
    };
    if !is_vault {
        let _ = fs::remove_file(&temp_path);
        return Err("The downloaded vault is damaged".to_string());
    }
    Ok(temp_path)
}

// Called with the lock held, so no command is writing to vault.db while it's read
fn seal_current_vault(
    vault: &UnlockedVault,
    vault_path: &Path,
    version: u64,
) -> Result<SealedVault, String> {
    let vault_file = match fs::read(vault_path) {
        Ok(bytes) => bytes,
        Err(_) => return Err("Could not read the vault file".to_string()),
    };
    // The salt and Master Slot go in the readable header: a new device unlocks with them
    let header = vault_file::read_header(&vault.connection)?;
    let bundle_header = BundleHeader {
        version,
        salt: header.salt,
        master_slot: header.master_slot,
    };

    let bundle = sync_bundle::seal_bundle(&vault.vault_key, &bundle_header, &vault_file)?;
    Ok(SealedVault {
        version,
        bundle,
        file_hash: Sha256::digest(&vault_file).into(),
    })
}

fn file_hash(path: &Path) -> Result<[u8; 32], String> {
    match fs::read(path) {
        Ok(bytes) => Ok(Sha256::digest(&bytes).into()),
        Err(_) => Err("Could not read the vault file".to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::crypto;
    use crate::slots;
    use std::time::SystemTime;
    use zeroize::Zeroizing;

    const VAULT_KEY: [u8; 32] = [5u8; 32];

    // A real vault file in a fresh temp folder, unlocked with VAULT_KEY.
    // The salt tells two test vaults apart.
    fn test_vault(salt: [u8; 16]) -> (UnlockedVault, PathBuf) {
        let mut name = [0u8; 8];
        crypto::fill_random(&mut name).unwrap();
        let path = std::env::temp_dir()
            .join(format!("adyton-test-{}", hex::encode(name)))
            .join("vault.db");

        let header = vault_file::VaultHeader {
            salt,
            master_slot: slots::wrap_vault_key(&[2u8; 32], &VAULT_KEY, slots::MASTER_SLOT_LABEL)
                .unwrap(),
            recovery_slot: slots::wrap_vault_key(
                &[3u8; 32],
                &VAULT_KEY,
                slots::RECOVERY_SLOT_LABEL,
            )
            .unwrap(),
        };
        let connection = vault_file::create_vault_file(&path, &header).unwrap();
        let vault = UnlockedVault {
            vault_key: Zeroizing::new(VAULT_KEY),
            connection,
            is_password_change_proven: false,
            last_activity: SystemTime::now(),
        };
        (vault, path)
    }

    // A device whose vault (told apart by its salt) last synced at `last_version`
    fn this_device(salt: [u8; 16], last_version: u64) -> (Mutex<AppState>, SyncState, PathBuf) {
        let (vault, path) = test_vault(salt);
        let saved = SyncState {
            server_url: "http://127.0.0.1:8787".to_string(),
            sync_code: "0123456789abcdef0123456789abcdef".to_string(),
            last_version,
            last_file_hash: file_hash(&path).unwrap(),
        };
        let app_state = AppState {
            vault_path: path.clone(),
            unlocked: Some(vault),
            pending_setup: None,
            pending_recovery: None,
        };
        (Mutex::new(app_state), saved, path)
    }

    // The server's copy: vault B (another salt), sealed as `version`
    fn server_bundle(version: u64) -> Vec<u8> {
        let (vault, path) = test_vault([9u8; 16]);
        let sealed = seal_current_vault(&vault, &path, version).unwrap();
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
        sealed.bundle
    }

    fn current_salt(state: &Mutex<AppState>) -> [u8; 16] {
        let app_state = state.lock().unwrap();
        let vault = app_state.unlocked.as_ref().unwrap();
        vault_file::read_header(&vault.connection).unwrap().salt
    }

    #[test]
    fn the_sealed_bundle_holds_exactly_the_vault_file() {
        let (vault, path) = test_vault([1u8; 16]);

        let sealed = seal_current_vault(&vault, &path, 7).unwrap();
        let opened = sync_bundle::open_bundle(&vault.vault_key, &sealed.bundle).unwrap();

        let file_on_disk = fs::read(&path).unwrap();
        assert_eq!(opened.vault_file.as_slice(), file_on_disk.as_slice());
        assert_eq!(opened.header.version, 7);
        assert_eq!(sealed.file_hash, file_hash(&path).unwrap());
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn a_newer_server_copy_replaces_the_vault_and_stays_unlocked() {
        let (state, saved, path) = this_device([1u8; 16], 4);

        let result = apply_download(&state, &saved, &server_bundle(5), false).unwrap();

        assert_eq!(result, DOWNLOADED);
        assert_eq!(current_salt(&state), [9u8; 16]);
        let state_path = sync_state::sync_state_path(&path);
        let stored = sync_state::read_sync_state(&state_path, &VAULT_KEY)
            .unwrap()
            .unwrap();
        assert_eq!(stored.last_version, 5);
        assert_eq!(stored.last_file_hash, file_hash(&path).unwrap());
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn the_same_version_is_up_to_date_and_changes_nothing() {
        let (state, saved, path) = this_device([1u8; 16], 5);

        let result = apply_download(&state, &saved, &server_bundle(5), false).unwrap();

        assert_eq!(result, UP_TO_DATE);
        assert_eq!(current_salt(&state), [1u8; 16]);
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn an_older_server_copy_is_refused_even_when_chosen() {
        let (state, saved, path) = this_device([1u8; 16], 5);

        assert!(apply_download(&state, &saved, &server_bundle(4), false).is_err());
        assert!(apply_download(&state, &saved, &server_bundle(4), true).is_err());
        assert_eq!(current_salt(&state), [1u8; 16]);
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn a_local_change_during_the_download_is_a_conflict() {
        let (state, mut saved, path) = this_device([1u8; 16], 4);
        // As if the file had changed since the last sync
        saved.last_file_hash = [0u8; 32];

        let result = apply_download(&state, &saved, &server_bundle(5), false).unwrap();

        assert_eq!(result, CONFLICT);
        assert_eq!(current_salt(&state), [1u8; 16]);
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn a_damaged_download_leaves_the_old_vault_untouched() {
        let (state, _saved, path) = this_device([1u8; 16], 4);
        let mut app_state = state.lock().unwrap();

        assert!(replace_vault_file(&mut app_state, b"not a vault").is_err());
        assert!(app_state.unlocked.is_some());
        drop(app_state);
        assert_eq!(current_salt(&state), [1u8; 16]);
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    // Talks to a real server, so it only runs on request:
    // cd server && cargo run --release, then in src-tauri: cargo test -- --ignored
    #[test]
    #[ignore]
    fn two_devices_sync_through_a_local_server() {
        let code = sync_state::new_sync_code().unwrap();
        let (device_a, mut saved_a, path_a) = this_device([1u8; 16], 0);
        let (device_b, mut saved_b, path_b) = this_device([9u8; 16], 0);
        saved_a.sync_code = code.clone();
        saved_b.sync_code = code;

        // A uploads version 1, B downloads it and now has A's vault
        let from_a = seal_with_lock(&device_a, 1).unwrap();
        assert_eq!(upload(&device_a, &saved_a, &from_a).unwrap(), UPLOADED);
        let bundle = sync_client::download(&saved_b.server_url, &saved_b.sync_code)
            .unwrap()
            .unwrap();
        assert_eq!(
            apply_download(&device_b, &saved_b, &bundle, false).unwrap(),
            DOWNLOADED
        );
        assert_eq!(current_salt(&device_b), [1u8; 16]);

        // Both upload version 2: the second one is a conflict
        let from_b = seal_with_lock(&device_b, 2).unwrap();
        assert_eq!(upload(&device_b, &saved_b, &from_b).unwrap(), UPLOADED);
        let from_a = seal_with_lock(&device_a, 2).unwrap();
        assert_eq!(upload(&device_a, &saved_a, &from_a).unwrap(), CONFLICT);

        fs::remove_dir_all(path_a.parent().unwrap()).unwrap();
        fs::remove_dir_all(path_b.parent().unwrap()).unwrap();
    }
}
