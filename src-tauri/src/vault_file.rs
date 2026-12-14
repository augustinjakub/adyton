// The vault file's header: everything needed to unlock, nothing secret.
// One SQLite file holds this header and (from B3) the encrypted records.
use rusqlite::{Connection, params};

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

pub fn create_vault(connection: &mut Connection, header: &VaultHeader) -> Result<(), String> {
    match write_header(connection, header) {
        Ok(()) => Ok(()),
        Err(_) => Err("Could not create the vault file".to_string()),
    }
}

// Returns rusqlite's own error type, so ? works on every line
fn write_header(connection: &mut Connection, header: &VaultHeader) -> rusqlite::Result<()> {
    // All or nothing: if a line fails, the dropped transaction is rolled back
    let transaction = connection.transaction()?;
    // Fails if the table exists, so an existing vault is never overwritten
    transaction.execute(CREATE_TABLE, [])?;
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
        create_vault(&mut connection, &sample_header()).unwrap();
        connection
    }

    #[test]
    fn read_header_gives_back_what_create_vault_wrote() {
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
    fn create_vault_never_overwrites_an_existing_vault() {
        let mut connection = new_vault();

        let result = create_vault(&mut connection, &sample_header());

        assert!(result.is_err());
    }

    #[test]
    fn read_header_fails_on_an_empty_file() {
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
}
