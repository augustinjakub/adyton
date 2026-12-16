// The vault's items: one encrypted record per row of the items table.
// Each record is encrypted on its own with the Vault Key, with its id as AAD.
use rusqlite::{Connection, Row, params};
use serde::{Deserialize, Serialize};
use uuid::Builder;
use zeroize::{Zeroize, ZeroizeOnDrop, Zeroizing};

use crate::crypto::{self, Encrypted};

const DAMAGED: &str = "A vault item is damaged";
const READ_FAILED: &str = "Could not read the vault";
const SAVE_FAILED: &str = "Could not save the item";
pub const NOT_FOUND: &str = "Item not found";

// Records are padded to a multiple of this, so the file shows only a size class
const PADDING_BLOCK: usize = 256;

// One item after decryption. It never crosses IPC as it is: the commands
// copy only the allowed fields into the types in types.rs.
// ZeroizeOnDrop: every field is wiped when the item is dropped, fields added later too
#[derive(Serialize, Deserialize, Zeroize, ZeroizeOnDrop)]
pub struct StoredItem {
    pub title: String,
    pub username: String,
    pub password: String,
    pub website: String,
    pub notes: String,
    pub is_favorite: bool,
    pub created_at: i64, // milliseconds since 1970, like JS Date.now()
    pub updated_at: i64,
    pub deleted_at: Option<i64>, // None = not in Trash
}

// The row as SQLite gives it back, before the nonce length is checked
struct StoredRow {
    id: String,
    nonce: Vec<u8>,
    ciphertext: Vec<u8>,
}

pub fn insert_item(
    connection: &Connection,
    key: &[u8; 32],
    item: &StoredItem,
) -> Result<String, String> {
    // A random (v4) UUID from our own RNG function: uuid's new_v4() would panic if
    // the OS generator failed. from_random_bytes sets the version and variant bits.
    let mut random_bytes = [0u8; 16];
    crypto::fill_random(&mut random_bytes)?;
    let id = Builder::from_random_bytes(random_bytes)
        .into_uuid()
        .to_string();

    let encrypted = encrypt_item(key, &id, item)?;
    let result = connection.execute(
        "INSERT INTO items (id, nonce, ciphertext) VALUES (?1, ?2, ?3)",
        params![id, encrypted.nonce, encrypted.ciphertext],
    );
    match result {
        Ok(_) => Ok(id),
        Err(_) => Err(SAVE_FAILED.to_string()),
    }
}

// Ok(None) = no item with this id
pub fn read_item(
    connection: &Connection,
    key: &[u8; 32],
    id: &str,
) -> Result<Option<StoredItem>, String> {
    let row = match read_row(connection, id) {
        Ok(row) => row,
        Err(rusqlite::Error::QueryReturnedNoRows) => return Ok(None),
        Err(_) => return Err(READ_FAILED.to_string()),
    };

    let item = decrypt_item(key, &row.id, row.nonce, row.ciphertext)?;
    Ok(Some(item))
}

// Every item with its id, for the list
pub fn read_all_items(
    connection: &Connection,
    key: &[u8; 32],
) -> Result<Vec<(String, StoredItem)>, String> {
    let rows = match read_all_rows(connection) {
        Ok(rows) => rows,
        Err(_) => return Err(READ_FAILED.to_string()),
    };

    let mut items = Vec::new();
    for row in rows {
        let item = decrypt_item(key, &row.id, row.nonce, row.ciphertext)?;
        items.push((row.id, item));
    }
    Ok(items)
}

pub fn update_item(
    connection: &Connection,
    key: &[u8; 32],
    id: &str,
    item: &StoredItem,
) -> Result<(), String> {
    // A fresh nonce on every write: encrypt() always picks a new one
    let encrypted = encrypt_item(key, id, item)?;
    let result = connection.execute(
        "UPDATE items SET nonce = ?1, ciphertext = ?2 WHERE id = ?3",
        params![encrypted.nonce, encrypted.ciphertext, id],
    );
    // execute returns how many rows changed: 0 = no item with this id
    match result {
        Ok(0) => Err(NOT_FOUND.to_string()),
        Ok(_) => Ok(()),
        Err(_) => Err(SAVE_FAILED.to_string()),
    }
}

// Permanent: the row is gone. No key needed, nothing is decrypted.
pub fn delete_item(connection: &Connection, id: &str) -> Result<(), String> {
    let result = connection.execute("DELETE FROM items WHERE id = ?1", params![id]);
    match result {
        Ok(0) => Err(NOT_FOUND.to_string()),
        Ok(_) => Ok(()),
        Err(_) => Err("Could not delete the item".to_string()),
    }
}

fn encrypt_item(key: &[u8; 32], id: &str, item: &StoredItem) -> Result<Encrypted, String> {
    // The JSON holds the password in plain text: wrapped at once, wiped on drop
    let json = match serde_json::to_vec(item) {
        Ok(json) => Zeroizing::new(json),
        Err(_) => return Err(SAVE_FAILED.to_string()),
    };
    let padded = pad_json(&json);
    // The id as AAD: this ciphertext only decrypts in the row with this id
    crypto::encrypt(key, &padded, id.as_bytes())
}

// AES-GCM hides content, not length. Spaces up to the next multiple of 256 bytes;
// JSON allows spaces after the value, so serde_json reads it back unchanged.
// pub: the settings are padded the same way (settings.rs).
pub fn pad_json(json: &[u8]) -> Zeroizing<Vec<u8>> {
    let padded_length = json.len().div_ceil(PADDING_BLOCK) * PADDING_BLOCK;
    // Full capacity up front: a Vec that grows moves and leaves an unwiped copy behind
    let mut padded = Zeroizing::new(Vec::with_capacity(padded_length));
    padded.extend_from_slice(json);
    padded.resize(padded_length, b' ');
    padded
}

fn decrypt_item(
    key: &[u8; 32],
    id: &str,
    nonce: Vec<u8>,
    ciphertext: Vec<u8>,
) -> Result<StoredItem, String> {
    // try_into fails on a wrong length, so a damaged row can't cause a panic
    let nonce: [u8; 12] = match nonce.try_into() {
        Ok(nonce) => nonce,
        Err(_) => return Err(DAMAGED.to_string()),
    };
    let encrypted = Encrypted { nonce, ciphertext };

    // Fails if the row was changed or moved from another id (the tag doesn't match)
    let json = match crypto::decrypt(key, &encrypted, id.as_bytes()) {
        Ok(json) => json,
        Err(_) => return Err(DAMAGED.to_string()),
    };
    match serde_json::from_slice(&json) {
        Ok(item) => Ok(item),
        Err(_) => Err(DAMAGED.to_string()),
    }
}

// These three return rusqlite's own error type, so ? works on every line
fn read_row(connection: &Connection, id: &str) -> rusqlite::Result<StoredRow> {
    connection.query_row(
        "SELECT id, nonce, ciphertext FROM items WHERE id = ?1",
        params![id],
        to_stored_row,
    )
}

fn read_all_rows(connection: &Connection) -> rusqlite::Result<Vec<StoredRow>> {
    let mut statement = connection.prepare("SELECT id, nonce, ciphertext FROM items")?;
    let mut rows = Vec::new();
    // query_map calls to_stored_row once per row; each call can fail, hence row?
    for row in statement.query_map([], to_stored_row)? {
        rows.push(row?);
    }
    Ok(rows)
}

fn to_stored_row(row: &Row) -> rusqlite::Result<StoredRow> {
    Ok(StoredRow {
        id: row.get(0)?,
        nonce: row.get(1)?,
        ciphertext: row.get(2)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault_file::CREATE_ITEMS_TABLE;

    // Any 32 bytes work as a key here; crypto.rs tests AES-GCM itself
    const KEY: [u8; 32] = [7u8; 32];

    fn empty_items_table() -> Connection {
        let connection = Connection::open_in_memory().unwrap();
        connection.execute(CREATE_ITEMS_TABLE, []).unwrap();
        connection
    }

    fn sample_item(title: &str) -> StoredItem {
        StoredItem {
            title: title.to_string(),
            username: "kuba".to_string(),
            password: "correct-horse-battery".to_string(),
            website: "https://github.com".to_string(),
            notes: "2FA on".to_string(),
            is_favorite: true,
            created_at: 1000,
            updated_at: 2000,
            deleted_at: None,
        }
    }

    // Is `needle` anywhere inside `haystack`? windows(n) = every run of n bytes in a row
    fn contains(haystack: &[u8], needle: &[u8]) -> bool {
        haystack
            .windows(needle.len())
            .any(|window| window == needle)
    }

    #[test]
    fn read_item_gives_back_what_insert_item_saved() {
        let connection = empty_items_table();
        let id = insert_item(&connection, &KEY, &sample_item("GitHub")).unwrap();

        let item = read_item(&connection, &KEY, &id).unwrap().unwrap();

        assert_eq!(item.title, "GitHub");
        assert_eq!(item.password, "correct-horse-battery");
        assert_eq!(item.notes, "2FA on");
        assert!(item.is_favorite);
        assert_eq!(item.created_at, 1000);
        assert_eq!(item.deleted_at, None);
    }

    #[test]
    fn read_item_returns_none_for_an_unknown_id() {
        let connection = empty_items_table();

        let result = read_item(&connection, &KEY, "no-such-id").unwrap();

        assert!(result.is_none());
    }

    #[test]
    fn a_record_copied_into_another_row_does_not_decrypt() {
        let connection = empty_items_table();
        let first_id = insert_item(&connection, &KEY, &sample_item("GitHub")).unwrap();
        let second_id = insert_item(&connection, &KEY, &sample_item("Bank")).unwrap();

        // An attacker with the file copies the first row's record into the second row
        let first_row = read_row(&connection, &first_id).unwrap();
        connection
            .execute(
                "UPDATE items SET nonce = ?1, ciphertext = ?2 WHERE id = ?3",
                params![first_row.nonce, first_row.ciphertext, second_id],
            )
            .unwrap();

        assert!(read_item(&connection, &KEY, &second_id).is_err());
    }

    #[test]
    fn update_item_saves_the_change_with_a_fresh_nonce() {
        let connection = empty_items_table();
        let id = insert_item(&connection, &KEY, &sample_item("GitHub")).unwrap();
        let before = read_row(&connection, &id).unwrap();

        update_item(&connection, &KEY, &id, &sample_item("GitLab")).unwrap();

        let after = read_row(&connection, &id).unwrap();
        assert_ne!(before.nonce, after.nonce);
        let item = read_item(&connection, &KEY, &id).unwrap().unwrap();
        assert_eq!(item.title, "GitLab");
    }

    #[test]
    fn the_stored_row_contains_no_plaintext() {
        let connection = empty_items_table();
        let id = insert_item(&connection, &KEY, &sample_item("GitHub")).unwrap();

        let row = read_row(&connection, &id).unwrap();

        assert!(!contains(&row.ciphertext, b"correct-horse-battery"));
        assert!(!contains(&row.ciphertext, b"GitHub"));
    }

    #[test]
    fn pad_json_rounds_up_to_the_next_block_with_spaces() {
        assert_eq!(pad_json(b"{}").len(), 256);
        assert_eq!(pad_json(&[b' '; 256]).len(), 256);
        assert_eq!(pad_json(&[b' '; 257]).len(), 512);

        let padded = pad_json(b"{}");
        assert_eq!(&padded[..2], b"{}");
        assert!(padded[2..].iter().all(|byte| *byte == b' '));
    }

    #[test]
    fn items_of_different_sizes_give_the_same_ciphertext_length() {
        let connection = empty_items_table();
        let short_id = insert_item(&connection, &KEY, &sample_item("X")).unwrap();
        let long_id = insert_item(&connection, &KEY, &sample_item("A longer title")).unwrap();

        let short_row = read_row(&connection, &short_id).unwrap();
        let long_row = read_row(&connection, &long_id).unwrap();

        // 256 bytes of padded JSON + the 16-byte GCM tag
        assert_eq!(short_row.ciphertext.len(), 256 + 16);
        assert_eq!(long_row.ciphertext.len(), 256 + 16);
    }

    // Records saved before padding existed (B3 Steps 1-6) must still open
    #[test]
    fn a_record_saved_without_padding_still_reads() {
        let connection = empty_items_table();
        let id = "old-record";
        let json = serde_json::to_vec(&sample_item("GitHub")).unwrap();
        let encrypted = crypto::encrypt(&KEY, &json, id.as_bytes()).unwrap();
        connection
            .execute(
                "INSERT INTO items (id, nonce, ciphertext) VALUES (?1, ?2, ?3)",
                params![id, encrypted.nonce, encrypted.ciphertext],
            )
            .unwrap();

        let item = read_item(&connection, &KEY, id).unwrap().unwrap();

        assert_eq!(item.title, "GitHub");
    }

    // ZeroizeOnDrop runs this same zeroize() when an item is dropped
    #[test]
    fn zeroize_clears_every_field() {
        let mut item = sample_item("GitHub");

        item.zeroize();

        assert_eq!(item.title, "");
        assert_eq!(item.password, "");
        assert_eq!(item.notes, "");
        assert!(!item.is_favorite);
        assert_eq!(item.created_at, 0);
        assert_eq!(item.updated_at, 0);
        assert_eq!(item.deleted_at, None);
    }

    #[test]
    fn delete_item_removes_only_that_row() {
        let connection = empty_items_table();
        let kept_id = insert_item(&connection, &KEY, &sample_item("GitHub")).unwrap();
        let deleted_id = insert_item(&connection, &KEY, &sample_item("Bank")).unwrap();

        delete_item(&connection, &deleted_id).unwrap();

        let items = read_all_items(&connection, &KEY).unwrap();
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].0, kept_id);
        assert_eq!(items[0].1.title, "GitHub");
    }
}
