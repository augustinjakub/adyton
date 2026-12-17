// "Add this device": a new device downloads the vault from the sync server and
// unlocks it with the master password. Only allowed while no vault exists here,
// so a join can never overwrite one.
use sha2::{Digest, Sha256};
use std::fs;
use std::sync::Mutex;
use std::time::SystemTime;
use tauri::State;
use zeroize::Zeroizing;

use crate::commands::sync::write_checked_temp;
use crate::crypto;
use crate::slots;
use crate::state::{AppState, UnlockedVault};
use crate::sync_bundle::{self, OpenedBundle};
use crate::sync_client;
use crate::sync_state::{self, SyncState};
use crate::vault_file;

const VAULT_EXISTS: &str = "This device already has a vault";
const UNAVAILABLE: &str = "App state is unavailable";

// A downloaded bundle opened with the master password
struct JoinedVault {
    vault_key: Zeroizing<[u8; 32]>,
    opened: OpenedBundle,
}

// Ok(false) = wrong master password, like unlock_vault
#[tauri::command(async)]
pub fn join_sync(
    state: State<Mutex<AppState>>,
    server_url: String,
    sync_code: String,
    master_password: String,
) -> Result<bool, String> {
    // Secrets from IPC: wrapped on the first lines, so these copies get wiped
    let master_password = Zeroizing::new(master_password);
    let sync_code = Zeroizing::new(sync_code);

    let server_url = server_url.trim().to_string();
    sync_client::check_server_url(&server_url)?;
    let sync_code = Zeroizing::new(clean_sync_code(&sync_code)?);

    let app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err(UNAVAILABLE.to_string()),
    };
    if app_state.vault_path.exists() {
        return Err(VAULT_EXISTS.to_string());
    }
    // Released before the slow parts: the download and Argon2id
    drop(app_state);

    let bundle = match sync_client::download(&server_url, &sync_code)? {
        Some(bundle) => bundle,
        None => return Err("Nothing on this server for that sync code".to_string()),
    };
    let joined = match open_with_password(&bundle, &master_password)? {
        Some(joined) => joined,
        None => return Ok(false),
    };

    let mut app_state = match state.lock() {
        Ok(guard) => guard,
        Err(_) => return Err(UNAVAILABLE.to_string()),
    };
    install_joined_vault(&mut app_state, joined, server_url, sync_code.to_string())?;
    Ok(true)
}

// 32 hex characters (new_sync_code); a pasted code may have spaces or capitals
fn clean_sync_code(code: &str) -> Result<String, String> {
    let cleaned = code.trim().to_ascii_lowercase();
    let is_hex = cleaned
        .chars()
        .all(|character| character.is_ascii_hexdigit());
    if cleaned.len() != 32 || !is_hex {
        return Err("A sync code is 32 characters: 0–9 and a–f".to_string());
    }
    Ok(cleaned)
}

// None = wrong password. The readable header gives the salt and the Master Slot.
fn open_with_password(bundle: &[u8], master_password: &str) -> Result<Option<JoinedVault>, String> {
    let header = sync_bundle::read_bundle_header(bundle)?;
    let master_key = crypto::derive_master_key(master_password, &header.salt)?;
    // The slot's GCM tag is the password check, as in unlock_vault
    let vault_key =
        match slots::unwrap_vault_key(&master_key, &header.master_slot, slots::MASTER_SLOT_LABEL) {
            Ok(vault_key) => vault_key,
            Err(_) => return Ok(None),
        };
    // The bundle's own tag: the header just used and the file arrived unchanged
    let opened = sync_bundle::open_bundle(&vault_key, bundle)?;
    Ok(Some(JoinedVault { vault_key, opened }))
}

// Called with the lock held: the file, the sync state, then unlocked
fn install_joined_vault(
    app_state: &mut AppState,
    joined: JoinedVault,
    server_url: String,
    sync_code: String,
) -> Result<(), String> {
    // Checked again: a vault may have been created during the download
    if app_state.vault_path.exists() {
        return Err(VAULT_EXISTS.to_string());
    }
    let vault_file = &joined.opened.vault_file;
    let temp_path = write_checked_temp(&app_state.vault_path, vault_file)?;
    if fs::rename(&temp_path, &app_state.vault_path).is_err() {
        let _ = fs::remove_file(&temp_path);
        return Err("Could not save the vault file".to_string());
    }
    let connection = vault_file::open_vault_file(&app_state.vault_path)?;

    // The first sync point: the version and the file this device starts from
    let saved = SyncState {
        server_url,
        sync_code,
        last_version: joined.opened.header.version,
        last_file_hash: Sha256::digest(vault_file.as_slice()).into(),
    };
    let state_path = sync_state::sync_state_path(&app_state.vault_path);
    sync_state::write_sync_state(&state_path, &joined.vault_key, &saved)?;

    app_state.unlocked = Some(UnlockedVault {
        vault_key: joined.vault_key,
        connection,
        is_password_change_proven: false,
        last_activity: SystemTime::now(),
    });
    // A "Create new vault" started earlier and abandoned isn't needed any more
    app_state.pending_setup = None;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sync_bundle::BundleHeader;
    use std::path::PathBuf;

    const VAULT_KEY: [u8; 32] = [5u8; 32];
    const PASSWORD: &str = "correct horse battery staple";

    fn temp_folder() -> PathBuf {
        let mut name = [0u8; 8];
        crypto::fill_random(&mut name).unwrap();
        std::env::temp_dir().join(format!("adyton-test-{}", hex::encode(name)))
    }

    // The other device's vault (master password PASSWORD), sealed as `version`
    fn bundle_from_other_device(version: u64) -> Vec<u8> {
        let folder = temp_folder();
        let path = folder.join("vault.db");
        let salt = [4u8; 16];
        let master_key = crypto::derive_master_key(PASSWORD, &salt).unwrap();
        let header = vault_file::VaultHeader {
            salt,
            master_slot: slots::wrap_vault_key(&master_key, &VAULT_KEY, slots::MASTER_SLOT_LABEL)
                .unwrap(),
            recovery_slot: slots::wrap_vault_key(
                &[3u8; 32],
                &VAULT_KEY,
                slots::RECOVERY_SLOT_LABEL,
            )
            .unwrap(),
        };
        let connection = vault_file::create_vault_file(&path, &header).unwrap();
        let stored = vault_file::read_header(&connection).unwrap();
        drop(connection);

        let bundle_header = BundleHeader {
            version,
            salt: stored.salt,
            master_slot: stored.master_slot,
        };
        let file = fs::read(&path).unwrap();
        let bundle = sync_bundle::seal_bundle(&VAULT_KEY, &bundle_header, &file).unwrap();
        fs::remove_dir_all(&folder).unwrap();
        bundle
    }

    // A device with no vault yet
    fn new_device() -> AppState {
        AppState {
            vault_path: temp_folder().join("vault.db"),
            unlocked: None,
            pending_setup: None,
            pending_recovery: None,
        }
    }

    #[test]
    fn a_pasted_sync_code_is_cleaned_and_checked() {
        let code = "0123456789abcdef0123456789abcdef";
        assert_eq!(
            clean_sync_code("  0123456789ABCDEF0123456789abcdef\n").unwrap(),
            code
        );
        assert!(clean_sync_code(&code[..31]).is_err());
        assert!(clean_sync_code("g123456789abcdef0123456789abcdef").is_err());
        assert!(clean_sync_code("").is_err());
    }

    #[test]
    fn the_master_password_opens_the_bundle() {
        let bundle = bundle_from_other_device(3);

        assert!(
            open_with_password(&bundle, "wrong password")
                .unwrap()
                .is_none()
        );
        let joined = open_with_password(&bundle, PASSWORD).unwrap().unwrap();
        assert_eq!(*joined.vault_key, VAULT_KEY);
        assert_eq!(joined.opened.header.version, 3);
    }

    #[test]
    fn joining_installs_the_vault_unlocked_with_its_sync_state() {
        let mut app_state = new_device();
        let bundle = bundle_from_other_device(3);
        let joined = open_with_password(&bundle, PASSWORD).unwrap().unwrap();
        let code = "0123456789abcdef0123456789abcdef".to_string();

        install_joined_vault(
            &mut app_state,
            joined,
            "https://sync.example".to_string(),
            code,
        )
        .unwrap();

        let vault = app_state.unlocked.as_ref().unwrap();
        assert_eq!(
            vault_file::read_header(&vault.connection).unwrap().salt,
            [4u8; 16]
        );
        let state_path = sync_state::sync_state_path(&app_state.vault_path);
        let saved = sync_state::read_sync_state(&state_path, &VAULT_KEY)
            .unwrap()
            .unwrap();
        assert_eq!(saved.last_version, 3);
        let file = fs::read(&app_state.vault_path).unwrap();
        let file_hash: [u8; 32] = Sha256::digest(&file).into();
        assert_eq!(saved.last_file_hash, file_hash);
        fs::remove_dir_all(app_state.vault_path.parent().unwrap()).unwrap();
    }

    #[test]
    fn joining_never_overwrites_a_vault() {
        let mut app_state = new_device();
        let folder = app_state.vault_path.parent().unwrap().to_path_buf();
        fs::create_dir_all(&folder).unwrap();
        fs::write(&app_state.vault_path, b"my existing vault").unwrap();
        let bundle = bundle_from_other_device(3);
        let joined = open_with_password(&bundle, PASSWORD).unwrap().unwrap();

        let result = install_joined_vault(&mut app_state, joined, String::new(), String::new());

        assert!(result.is_err());
        assert!(app_state.unlocked.is_none());
        assert_eq!(
            fs::read(&app_state.vault_path).unwrap(),
            b"my existing vault"
        );
        fs::remove_dir_all(&folder).unwrap();
    }

    // Talks to a real server, so it only runs on request:
    // cd server && cargo run --release, then in src-tauri: cargo test -- --ignored
    #[test]
    #[ignore]
    fn a_new_device_joins_through_a_local_server() {
        let url = "http://127.0.0.1:8787";
        let code = sync_state::new_sync_code().unwrap();
        assert!(sync_client::upload(url, &code, 1, &bundle_from_other_device(1)).unwrap());

        let mut app_state = new_device();
        let bundle = sync_client::download(url, &code).unwrap().unwrap();
        let joined = open_with_password(&bundle, PASSWORD).unwrap().unwrap();
        install_joined_vault(&mut app_state, joined, url.to_string(), code).unwrap();

        assert!(app_state.unlocked.is_some());
        fs::remove_dir_all(app_state.vault_path.parent().unwrap()).unwrap();
    }
}
