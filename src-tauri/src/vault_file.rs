// The vault file: one SQLite file with the header (everything needed to
// unlock, nothing secret) and the items table (one encrypted record per row).
use rusqlite::{Connection, OpenFlags, params};
use std::fs;
use std::path::Path;

use crate::crypto::Encrypted;

// v1 = the Argon2id constants in crypto.rs. Stronger settings later = v2.
const KDF_VERSION: u32 = 1;

const DAMAGED: &str = "The vault file is damaged";

// CHECK (id = 1): the table can only ever hold one header row
const CREATE_TABLE: &str = "CREATE TABLE vault_meta (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    kdf_version INTEGER NOT NULL,
    salt BLOB NOT NULL,
    master_nonce BLOB NOT NULL,
    master_ciphertext BLOB NOT NULL,
    recovery_nonce BLOB NOT NULL,
    recovery_ciphertext BLOB NOT NULL
)";

// Only the id is readable: title, password, timestamps… are all in the ciphertext.
// NOT NULL on the id too: SQLite would otherwise accept a NULL primary key.
pub const CREATE_ITEMS_TABLE: &str = "CREATE TABLE items (
    id TEXT PRIMARY KEY NOT NULL,
    nonce BLOB NOT NULL,
    ciphertext BLOB NOT NULL
)";

// One row, encrypted like a record (settings.rs). No row = the default settings.
pub const CREATE_SETTINGS_TABLE: &str = "CREATE TABLE settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    nonce BLOB NOT NULL,
    ciphertext BLOB NOT NULL
)";

pub struct VaultHeader {
    pub salt: [u8; 16],
    pub master_slot: Encrypted,
    pub recovery_slot: Encrypted,
}

// The row as SQLite gives it back, before the lengths are checked
struct StoredHeader {
    kdf_version: u32,
    salt: Vec<u8>,
    master_nonce: Vec<u8>,
    master_ciphertext: Vec<u8>,
    recovery_nonce: Vec<u8>,
    recovery_ciphertext: Vec<u8>,
}

// SQLite only marks a deleted row's space as free; with this on it overwrites it with zeros.
// The setting belongs to the connection, not the file, so every open sets it again.
fn turn_on_secure_delete(connection: &Connection) -> rusqlite::Result<()> {
    connection.execute_batch("PRAGMA secure_delete = ON")
}

// Returns rusqlite's own error type, so ? works on every line
fn write_new_vault(connection: &mut Connection, header: &VaultHeader) -> rusqlite::Result<()> {
    turn_on_secure_delete(connection)?;
    // All or nothing: if a line fails, the dropped transaction is rolled back
    let transaction = connection.transaction()?;
    // Fails if the table exists, so an existing vault is never overwritten
    transaction.execute(CREATE_TABLE, [])?;
    transaction.execute(CREATE_ITEMS_TABLE, [])?;
    transaction.execute(CREATE_SETTINGS_TABLE, [])?;
    // ?1…?6 are placeholders: values are never pasted into the SQL text
    transaction.execute(
        "INSERT INTO vault_meta (id, kdf_version, salt, master_nonce, master_ciphertext,
            recovery_nonce, recovery_ciphertext) VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            KDF_VERSION,
            header.salt,
            header.master_slot.nonce,
            header.master_slot.ciphertext,
            header.recovery_slot.nonce,
            header.recovery_slot.ciphertext,
        ],
    )?;
    transaction.commit()
}

// New vault on disk: folder, file, all three tables. Never over an existing file.
// Returns the open connection: the new vault starts unlocked.
pub fn create_vault_file(path: &Path, header: &VaultHeader) -> Result<Connection, String> {
    if path.exists() {
        return Err("A vault already exists".to_string());
    }

    // The app data folder doesn't exist before the first vault
    let folder = match path.parent() {
        Some(folder) => folder,
        None => return Err("Could not create the vault folder".to_string()),
    };
    if fs::create_dir_all(folder).is_err() {
        return Err("Could not create the vault folder".to_string());
    }

    let mut connection = match Connection::open(path) {
        Ok(connection) => connection,
        Err(_) => return Err("Could not create the vault file".to_string()),
    };

    match write_new_vault(&mut connection, header) {
        Ok(()) => Ok(connection),
        Err(_) => {
            // No file was there a moment ago, so this one is ours. An empty file
            // would look like a damaged vault, so remove it (closed first, for Windows).
            drop(connection);
            let _ = fs::remove_file(path);
            Err("Could not create the vault file".to_string())
        }
    }
}

// Unlock only opens: without the CREATE flag a missing file is an error,
// not a new empty file that would then look like a damaged vault
pub fn open_vault_file(path: &Path) -> Result<Connection, String> {
    let connection = match Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_WRITE) {
        Ok(connection) => connection,
        Err(_) => return Err("Could not open the vault file".to_string()),
    };
    match turn_on_secure_delete(&connection) {
        Ok(()) => Ok(connection),
        Err(_) => Err("Could not open the vault file".to_string()),
    }
}

pub fn read_header(connection: &Connection) -> Result<VaultHeader, String> {
    let stored = match read_stored_header(connection) {
        Ok(stored) => stored,
        Err(_) => return Err(DAMAGED.to_string()),
    };

    if stored.kdf_version != KDF_VERSION {
        return Err("This vault file has an unsupported version".to_string());
    }

    // try_into fails on a wrong length, so a damaged file can't cause a panic
    let salt: [u8; 16] = match stored.salt.try_into() {
        Ok(salt) => salt,
        Err(_) => return Err(DAMAGED.to_string()),
    };
    let master_nonce: [u8; 12] = match stored.master_nonce.try_into() {
        Ok(nonce) => nonce,
        Err(_) => return Err(DAMAGED.to_string()),
    };
    let recovery_nonce: [u8; 12] = match stored.recovery_nonce.try_into() {
        Ok(nonce) => nonce,
        Err(_) => return Err(DAMAGED.to_string()),
    };

    Ok(VaultHeader {
        salt,
        master_slot: Encrypted {
            nonce: master_nonce,
            ciphertext: stored.master_ciphertext,
        },
        recovery_slot: Encrypted {
            nonce: recovery_nonce,
            ciphertext: stored.recovery_ciphertext,
        },
    })
}

// Password change and recovery: a new salt and a new Master Slot for the same
// Vault Key. The Recovery Slot and the items aren't touched. One statement is
// all or nothing in SQLite, so no transaction is needed.
pub fn replace_master_slot(
    connection: &Connection,
    salt: &[u8; 16],
    master_slot: &Encrypted,
) -> Result<(), String> {
    let result = connection.execute(
        "UPDATE vault_meta SET salt = ?1, master_nonce = ?2, master_ciphertext = ?3
            WHERE id = 1",
        params![salt, master_slot.nonce, master_slot.ciphertext],
    );
    match result {
        Ok(1) => Ok(()),
        // 0 rows = no header: the password did NOT change, so it must not look like success
        Ok(_) => Err(DAMAGED.to_string()),
        Err(_) => Err("Could not save the new password".to_string()),
    }
}

fn read_stored_header(connection: &Connection) -> rusqlite::Result<StoredHeader> {
    connection.query_row(
        "SELECT kdf_version, salt, master_nonce, master_ciphertext, recovery_nonce,
            recovery_ciphertext FROM vault_meta WHERE id = 1",
        [],
        |row| {
            Ok(StoredHeader {
                kdf_version: row.get(0)?,
                salt: row.get(1)?,
                master_nonce: row.get(2)?,
                master_ciphertext: row.get(3)?,
                recovery_nonce: row.get(4)?,
                recovery_ciphertext: row.get(5)?,
            })
        },
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{crypto, slots};

    // Not real slots: the file only stores bytes, slots.rs tests the crypto.
    // 48 bytes = a 32-byte key + the 16-byte tag, like a real slot.
    fn sample_header() -> VaultHeader {
        VaultHeader {
            salt: [1u8; 16],
            master_slot: Encrypted {
                nonce: [2u8; 12],
                ciphertext: vec![3u8; 48],
            },
            recovery_slot: Encrypted {
                nonce: [4u8; 12],
                ciphertext: vec![5u8; 48],
            },
        }
    }

    fn new_vault() -> Connection {
        let mut connection = Connection::open_in_memory().unwrap();
        write_new_vault(&mut connection, &sample_header()).unwrap();
        connection
    }

    // A fresh folder in the OS temp dir, so the test also creates the folder
    fn temp_vault_path() -> std::path::PathBuf {
        let mut name = [0u8; 8];
        crypto::fill_random(&mut name).unwrap();
        std::env::temp_dir()
            .join(format!("adyton-test-{}", hex::encode(name)))
            .join("vault.db")
    }

    #[test]
    fn create_vault_file_makes_the_folder_and_a_readable_vault() {
        let path = temp_vault_path();

        create_vault_file(&path, &sample_header()).unwrap();
        let header = read_header(&Connection::open(&path).unwrap()).unwrap();

        assert_eq!(header.salt, sample_header().salt);
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn create_vault_file_never_overwrites_a_file() {
        let path = temp_vault_path();
        create_vault_file(&path, &sample_header()).unwrap();

        let result = create_vault_file(&path, &sample_header());

        assert!(result.is_err());
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn open_vault_file_never_creates_a_missing_file() {
        let path = temp_vault_path();
        fs::create_dir_all(path.parent().unwrap()).unwrap();

        let result = open_vault_file(&path);

        assert!(result.is_err());
        assert!(!path.exists());
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    fn secure_delete_setting(connection: &Connection) -> i64 {
        connection
            .query_row("PRAGMA secure_delete", [], |row| row.get(0))
            .unwrap()
    }

    #[test]
    fn create_and_open_both_turn_on_secure_delete() {
        let path = temp_vault_path();

        let created = create_vault_file(&path, &sample_header()).unwrap();
        assert_eq!(secure_delete_setting(&created), 1);
        drop(created);

        let opened = open_vault_file(&path).unwrap();
        assert_eq!(secure_delete_setting(&opened), 1);
        drop(opened);
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn a_deleted_row_does_not_stay_in_the_file() {
        let path = temp_vault_path();
        let marker = vec![0xABu8; 300];
        let connection = create_vault_file(&path, &sample_header()).unwrap();
        connection
            .execute(
                "INSERT INTO items (id, nonce, ciphertext) VALUES ('a', x'00', ?1)",
                params![marker],
            )
            .unwrap();
        drop(connection);
        // First prove the test can see the bytes at all
        let before = fs::read(&path).unwrap();
        assert!(before.windows(300).any(|window| window == marker));

        let connection = open_vault_file(&path).unwrap();
        connection
            .execute("DELETE FROM items WHERE id = 'a'", [])
            .unwrap();
        drop(connection);

        let after = fs::read(&path).unwrap();
        assert!(!after.windows(300).any(|window| window == marker));
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn read_header_gives_back_what_write_new_vault_wrote() {
        let connection = new_vault();
        let expected = sample_header();

        let header = read_header(&connection).unwrap();

        assert_eq!(header.salt, expected.salt);
        assert_eq!(header.master_slot.nonce, expected.master_slot.nonce);
        assert_eq!(
            header.master_slot.ciphertext,
            expected.master_slot.ciphertext
        );
        assert_eq!(header.recovery_slot.nonce, expected.recovery_slot.nonce);
        assert_eq!(
            header.recovery_slot.ciphertext,
            expected.recovery_slot.ciphertext
        );
    }

    #[test]
    fn write_new_vault_never_overwrites_an_existing_vault() {
        let mut connection = new_vault();

        let result = write_new_vault(&mut connection, &sample_header());

        assert!(result.is_err());
    }

    #[test]
    fn write_new_vault_creates_empty_items_and_settings_tables() {
        let connection = new_vault();

        let item_count: i64 = connection
            .query_row("SELECT COUNT(*) FROM items", [], |row| row.get(0))
            .unwrap();
        let settings_count: i64 = connection
            .query_row("SELECT COUNT(*) FROM settings", [], |row| row.get(0))
            .unwrap();

        assert_eq!(item_count, 0);
        assert_eq!(settings_count, 0);
    }

    #[test]
    fn items_table_refuses_a_row_without_an_id() {
        let connection = new_vault();

        let result = connection.execute(
            "INSERT INTO items (id, nonce, ciphertext) VALUES (NULL, x'00', x'00')",
            [],
        );

        assert!(result.is_err());
    }

    #[test]
    fn read_header_fails_on_an_empty_database() {
        let connection = Connection::open_in_memory().unwrap();

        assert!(read_header(&connection).is_err());
    }

    #[test]
    fn read_header_refuses_an_unknown_kdf_version() {
        let connection = new_vault();
        connection
            .execute("UPDATE vault_meta SET kdf_version = 2", [])
            .unwrap();

        // .err(): unwrap_err() would need VaultHeader to be printable (Debug)
        let error = read_header(&connection).err();

        assert_eq!(
            error,
            Some("This vault file has an unsupported version".to_string())
        );
    }

    #[test]
    fn read_header_refuses_a_salt_of_the_wrong_length() {
        let connection = new_vault();
        connection
            .execute("UPDATE vault_meta SET salt = x'00'", [])
            .unwrap();

        let error = read_header(&connection).err();

        assert_eq!(error, Some(DAMAGED.to_string()));
    }

    #[test]
    fn replace_master_slot_changes_the_password_and_keeps_the_recovery_slot() {
        // Random keys stand in for the Master Keys: Argon2id isn't what's tested here
        let vault_key = crypto::generate_key().unwrap();
        let old_master_key = crypto::generate_key().unwrap();
        let new_master_key = crypto::generate_key().unwrap();
        let recovery_key = crypto::generate_key().unwrap();
        let header = VaultHeader {
            salt: [1u8; 16],
            master_slot: slots::wrap_vault_key(
                &old_master_key,
                &vault_key,
                slots::MASTER_SLOT_LABEL,
            )
            .unwrap(),
            recovery_slot: slots::wrap_vault_key(
                &recovery_key,
                &vault_key,
                slots::RECOVERY_SLOT_LABEL,
            )
            .unwrap(),
        };
        let mut connection = Connection::open_in_memory().unwrap();
        write_new_vault(&mut connection, &header).unwrap();

        let new_slot =
            slots::wrap_vault_key(&new_master_key, &vault_key, slots::MASTER_SLOT_LABEL).unwrap();
        replace_master_slot(&connection, &[9u8; 16], &new_slot).unwrap();
        let stored = read_header(&connection).unwrap();

        assert_eq!(stored.salt, [9u8; 16]);
        let from_new_key = slots::unwrap_vault_key(
            &new_master_key,
            &stored.master_slot,
            slots::MASTER_SLOT_LABEL,
        )
        .unwrap();
        assert_eq!(*from_new_key, *vault_key);
        let from_old_key = slots::unwrap_vault_key(
            &old_master_key,
            &stored.master_slot,
            slots::MASTER_SLOT_LABEL,
        );
        assert!(from_old_key.is_err());
        let from_recovery_key = slots::unwrap_vault_key(
            &recovery_key,
            &stored.recovery_slot,
            slots::RECOVERY_SLOT_LABEL,
        )
        .unwrap();
        assert_eq!(*from_recovery_key, *vault_key);
    }

    #[test]
    fn the_old_master_slot_does_not_stay_in_the_file() {
        let path = temp_vault_path();
        let old_slot = sample_header().master_slot.ciphertext;
        let new_slot = Encrypted {
            nonce: [6u8; 12],
            ciphertext: vec![7u8; 48],
        };
        drop(create_vault_file(&path, &sample_header()).unwrap());
        // First prove the test can see the old bytes at all
        let before = fs::read(&path).unwrap();
        assert!(before.windows(48).any(|window| window == old_slot));

        let connection = open_vault_file(&path).unwrap();
        replace_master_slot(&connection, &[8u8; 16], &new_slot).unwrap();
        drop(connection);

        let after = fs::read(&path).unwrap();
        assert!(!after.windows(48).any(|window| window == old_slot));
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn replace_master_slot_fails_without_a_header_row() {
        let connection = new_vault();
        connection.execute("DELETE FROM vault_meta", []).unwrap();

        let result = replace_master_slot(&connection, &[9u8; 16], &sample_header().master_slot);

        assert_eq!(result, Err(DAMAGED.to_string()));
    }
}
