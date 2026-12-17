// What this device remembers about sync, in its own file next to vault.db.
// Not inside vault.db: that file is what gets synced, so the other device's
// copy would overwrite it. Encrypted with the Vault Key, like the settings.
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use zeroize::{Zeroize, ZeroizeOnDrop, Zeroizing};

use crate::crypto::{self, Encrypted};
use crate::items;

// The AAD: binds this file's ciphertext to its purpose (see settings.rs)
const SYNC_STATE_LABEL: &[u8] = b"adyton/v1/sync-state";

const DAMAGED: &str = "The sync settings are damaged";
const SAVE_FAILED: &str = "Could not save the sync settings";

// The sync code is the login to the server: wiped on drop
#[derive(Serialize, Deserialize, Zeroize, ZeroizeOnDrop)]
pub struct SyncState {
    pub server_url: String,
    pub sync_code: String,
    // The server version this device last uploaded or downloaded
    pub last_version: u64,
    // SHA-256 of vault.db at that moment: a different hash = changed since
    pub last_file_hash: [u8; 32],
}

// Next to vault.db, in the same app data folder
pub fn sync_state_path(vault_path: &Path) -> PathBuf {
    vault_path.with_file_name("sync-state.bin")
}

// No file = this device isn't connected to a server
pub fn read_sync_state(path: &Path, vault_key: &[u8; 32]) -> Result<Option<SyncState>, String> {
    if !path.exists() {
        return Ok(None);
    }
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(_) => return Err(DAMAGED.to_string()),
    };
    // File layout: nonce (12) | ciphertext. Checked first, so the slices can't panic.
    if bytes.len() < 12 {
        return Err(DAMAGED.to_string());
    }
    let nonce: [u8; 12] = match bytes[..12].try_into() {
        Ok(nonce) => nonce,
        Err(_) => return Err(DAMAGED.to_string()),
    };
    let encrypted = Encrypted {
        nonce,
        ciphertext: bytes[12..].to_vec(),
    };

    let json = match crypto::decrypt(vault_key, &encrypted, SYNC_STATE_LABEL) {
        Ok(json) => json,
        Err(_) => return Err(DAMAGED.to_string()),
    };
    match serde_json::from_slice(&json) {
        Ok(state) => Ok(Some(state)),
        Err(_) => Err(DAMAGED.to_string()),
    }
}

pub fn write_sync_state(
    path: &Path,
    vault_key: &[u8; 32],
    state: &SyncState,
) -> Result<(), String> {
    // Holds the sync code: wrapped so the buffer is wiped
    let json = match serde_json::to_vec(state) {
        Ok(json) => Zeroizing::new(json),
        Err(_) => return Err(SAVE_FAILED.to_string()),
    };
    // Padded like the settings, so the file size doesn't show the URL's length
    let padded = items::pad_json(&json);
    let encrypted = crypto::encrypt(vault_key, &padded, SYNC_STATE_LABEL)?;

    let mut bytes = encrypted.nonce.to_vec();
    bytes.extend_from_slice(&encrypted.ciphertext);
    match fs::write(path, bytes) {
        Ok(()) => Ok(()),
        Err(_) => Err(SAVE_FAILED.to_string()),
    }
}

pub fn delete_sync_state(path: &Path) -> Result<(), String> {
    if !path.exists() {
        return Ok(());
    }
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(_) => Err("Could not remove the sync settings".to_string()),
    }
}

// 16 random bytes = 128 bits: can't be guessed over the network, short enough to type
pub fn new_sync_code() -> Result<String, String> {
    let mut bytes = Zeroizing::new([0u8; 16]);
    crypto::fill_random(bytes.as_mut_slice())?;

    let mut code = String::with_capacity(32);
    for byte in bytes.iter() {
        // Two hex digits per byte, e.g. 7 -> "07", 255 -> "ff"
        code.push_str(&format!("{byte:02x}"));
    }
    Ok(code)
}

#[cfg(test)]
mod tests {
    use super::*;

    const KEY: [u8; 32] = [7u8; 32];

    // A fresh folder in the OS temp dir (same idea as in vault_file.rs)
    fn temp_state_path() -> std::path::PathBuf {
        let mut name = [0u8; 8];
        crypto::fill_random(&mut name).unwrap();
        let folder = std::env::temp_dir().join(format!("adyton-test-{}", hex::encode(name)));
        fs::create_dir_all(&folder).unwrap();
        folder.join("sync-state.bin")
    }

    fn sample_state() -> SyncState {
        SyncState {
            server_url: "https://sync.example.com".to_string(),
            sync_code: "0123456789abcdef0123456789abcdef".to_string(),
            last_version: 4,
            last_file_hash: [9u8; 32],
        }
    }

    #[test]
    fn read_gives_back_what_write_saved() {
        let path = temp_state_path();
        write_sync_state(&path, &KEY, &sample_state()).unwrap();

        let state = read_sync_state(&path, &KEY).unwrap().unwrap();

        assert_eq!(state.server_url, "https://sync.example.com");
        assert_eq!(state.sync_code, "0123456789abcdef0123456789abcdef");
        assert_eq!(state.last_version, 4);
        assert_eq!(state.last_file_hash, [9u8; 32]);
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn no_file_means_not_connected() {
        let path = temp_state_path();

        assert!(read_sync_state(&path, &KEY).unwrap().is_none());
        assert!(delete_sync_state(&path).is_ok());
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn another_key_or_a_short_file_is_an_error() {
        let path = temp_state_path();
        write_sync_state(&path, &KEY, &sample_state()).unwrap();
        assert!(read_sync_state(&path, &[8u8; 32]).is_err());

        fs::write(&path, [0u8; 5]).unwrap();
        assert!(read_sync_state(&path, &KEY).is_err());
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn the_file_contains_no_plaintext() {
        let path = temp_state_path();
        write_sync_state(&path, &KEY, &sample_state()).unwrap();

        let bytes = fs::read(&path).unwrap();
        let code = b"0123456789abcdef0123456789abcdef";

        assert!(!bytes.windows(code.len()).any(|window| window == code));
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn new_sync_code_is_32_hex_characters_and_new_each_time() {
        let first = new_sync_code().unwrap();
        let second = new_sync_code().unwrap();

        assert_eq!(first.len(), 32);
        assert!(first.chars().all(|character| character.is_ascii_hexdigit()));
        assert_ne!(first, second);
    }
}
