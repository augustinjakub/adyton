// The app settings, stored inside the vault: one row, encrypted with the
// Vault Key like a record. Unreadable without the key, and a changed row
// fails the GCM tag, so nobody can switch the clipboard clear off in the file.
use rusqlite::{Connection, params};

use crate::crypto::{self, Encrypted};
use crate::items;
use crate::types::AppSettings;

// The AAD: binds the ciphertext to the settings row. Item rows use their UUID,
// so a record can't be moved in here (or the settings into an item row).
const SETTINGS_LABEL: &[u8] = b"adyton/v1/settings";

const DAMAGED: &str = "The settings are damaged";
const SAVE_FAILED: &str = "Could not save the settings";

// Until the first save. A deleted row only brings these safe values back.
const DEFAULT_SETTINGS: AppSettings = AppSettings {
    auto_lock_minutes: 5,
    clipboard_clear_seconds: 30,
};

// The only values the dialog offers. A script could send anything else.
const AUTO_LOCK_CHOICES: [u32; 5] = [0, 1, 3, 5, 10];
const CLIPBOARD_CLEAR_CHOICES: [u32; 4] = [15, 30, 60, 90];

pub fn is_allowed(settings: &AppSettings) -> bool {
    let is_auto_lock_allowed = AUTO_LOCK_CHOICES.contains(&settings.auto_lock_minutes);
    let is_clipboard_clear_allowed =
        CLIPBOARD_CLEAR_CHOICES.contains(&settings.clipboard_clear_seconds);
    is_auto_lock_allowed && is_clipboard_clear_allowed
}

pub fn read_settings(connection: &Connection, key: &[u8; 32]) -> Result<AppSettings, String> {
    let row = connection.query_row(
        "SELECT nonce, ciphertext FROM settings WHERE id = 1",
        [],
        |row| {
            let nonce: Vec<u8> = row.get(0)?;
            let ciphertext: Vec<u8> = row.get(1)?;
            Ok((nonce, ciphertext))
        },
    );
    let (nonce, ciphertext) = match row {
        Ok(row) => row,
        Err(rusqlite::Error::QueryReturnedNoRows) => return Ok(DEFAULT_SETTINGS),
        Err(_) => return Err("Could not read the settings".to_string()),
    };

    // try_into fails on a wrong length, so a damaged row can't cause a panic
    let nonce: [u8; 12] = match nonce.try_into() {
        Ok(nonce) => nonce,
        Err(_) => return Err(DAMAGED.to_string()),
    };
    let encrypted = Encrypted { nonce, ciphertext };

    let json = match crypto::decrypt(key, &encrypted, SETTINGS_LABEL) {
        Ok(json) => json,
        Err(_) => return Err(DAMAGED.to_string()),
    };
    match serde_json::from_slice(&json) {
        Ok(settings) => Ok(settings),
        Err(_) => Err(DAMAGED.to_string()),
    }
}

pub fn write_settings(
    connection: &Connection,
    key: &[u8; 32],
    settings: &AppSettings,
) -> Result<(), String> {
    let json = match serde_json::to_vec(settings) {
        Ok(json) => json,
        Err(_) => return Err(SAVE_FAILED.to_string()),
    };
    // Padded like the records: otherwise the length shows 1- vs 2-digit values
    let padded = items::pad_json(&json);
    // A fresh nonce on every save: encrypt() always picks a new one
    let encrypted = crypto::encrypt(key, &padded, SETTINGS_LABEL)?;

    // OR REPLACE: the first save inserts the row, later saves replace it
    let result = connection.execute(
        "INSERT OR REPLACE INTO settings (id, nonce, ciphertext) VALUES (1, ?1, ?2)",
        params![encrypted.nonce, encrypted.ciphertext],
    );
    match result {
        Ok(_) => Ok(()),
        Err(_) => Err(SAVE_FAILED.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::items::StoredItem;
    use crate::vault_file::{CREATE_ITEMS_TABLE, CREATE_SETTINGS_TABLE};

    // Any 32 bytes work as a key here; crypto.rs tests AES-GCM itself
    const KEY: [u8; 32] = [7u8; 32];

    fn empty_tables() -> Connection {
        let connection = Connection::open_in_memory().unwrap();
        connection.execute(CREATE_ITEMS_TABLE, []).unwrap();
        connection.execute(CREATE_SETTINGS_TABLE, []).unwrap();
        connection
    }

    fn settings(auto_lock_minutes: u32, clipboard_clear_seconds: u32) -> AppSettings {
        AppSettings {
            auto_lock_minutes,
            clipboard_clear_seconds,
        }
    }

    fn stored_ciphertext_length(connection: &Connection) -> usize {
        let ciphertext: Vec<u8> = connection
            .query_row("SELECT ciphertext FROM settings WHERE id = 1", [], |row| {
                row.get(0)
            })
            .unwrap();
        ciphertext.len()
    }

    #[test]
    fn a_new_vault_gives_the_default_settings() {
        let connection = empty_tables();

        let read = read_settings(&connection, &KEY).unwrap();

        assert_eq!(read.auto_lock_minutes, 5);
        assert_eq!(read.clipboard_clear_seconds, 30);
    }

    #[test]
    fn read_settings_gives_back_the_last_save() {
        let connection = empty_tables();
        write_settings(&connection, &KEY, &settings(10, 60)).unwrap();
        write_settings(&connection, &KEY, &settings(0, 90)).unwrap();

        let read = read_settings(&connection, &KEY).unwrap();

        assert_eq!(read.auto_lock_minutes, 0);
        assert_eq!(read.clipboard_clear_seconds, 90);
    }

    #[test]
    fn settings_do_not_open_with_another_key() {
        let connection = empty_tables();
        write_settings(&connection, &KEY, &settings(10, 60)).unwrap();

        assert!(read_settings(&connection, &[8u8; 32]).is_err());
    }

    #[test]
    fn a_record_copied_into_the_settings_row_does_not_decrypt() {
        let connection = empty_tables();
        let item = StoredItem {
            title: "GitHub".to_string(),
            username: String::new(),
            password: String::new(),
            website: String::new(),
            notes: String::new(),
            is_favorite: false,
            created_at: 0,
            updated_at: 0,
            deleted_at: None,
        };
        items::insert_item(&connection, &KEY, &item).unwrap();

        // An attacker with the file copies a record's bytes into the settings row
        connection
            .execute(
                "INSERT INTO settings (id, nonce, ciphertext)
                    SELECT 1, nonce, ciphertext FROM items",
                [],
            )
            .unwrap();

        assert!(read_settings(&connection, &KEY).is_err());
    }

    #[test]
    fn short_and_long_values_give_the_same_ciphertext_length() {
        let connection = empty_tables();

        write_settings(&connection, &KEY, &settings(0, 15)).unwrap();
        let short_length = stored_ciphertext_length(&connection);
        write_settings(&connection, &KEY, &settings(10, 90)).unwrap();
        let long_length = stored_ciphertext_length(&connection);

        // 256 bytes of padded JSON + the 16-byte GCM tag
        assert_eq!(short_length, 256 + 16);
        assert_eq!(long_length, 256 + 16);
    }

    #[test]
    fn only_the_offered_values_are_allowed() {
        assert!(is_allowed(&settings(0, 15)));
        assert!(is_allowed(&settings(10, 90)));
        // 0 seconds would switch the clipboard clear off
        assert!(!is_allowed(&settings(5, 0)));
        assert!(!is_allowed(&settings(2, 30)));
        // Offered until 16.12, too long for a password manager
        assert!(!is_allowed(&settings(15, 30)));
        assert!(!is_allowed(&settings(30, 30)));
        assert!(!is_allowed(&settings(5, 31)));
    }
}
