use rusqlite::{Connection, params};

pub struct StoredVault {
    pub version: i64,
    pub data: Vec<u8>,
}

pub fn open(path: &str) -> rusqlite::Result<Connection> {
    let connection = Connection::open(path)?;
    // One row per sync token. The server keeps only a hash of the token
    connection.execute(
        "CREATE TABLE IF NOT EXISTS vaults (
            token_hash BLOB PRIMARY KEY,
            version INTEGER NOT NULL,
            data BLOB NOT NULL
        )",
        [],
    )?;
    Ok(connection)
}

pub fn read_vault(
    connection: &Connection,
    token_hash: &[u8; 32],
) -> rusqlite::Result<Option<StoredVault>> {
    let result = connection.query_row(
        "SELECT version, data FROM vaults WHERE token_hash = ?1",
        params![token_hash],
        |row| {
            Ok(StoredVault {
                version: row.get(0)?,
                data: row.get(1)?,
            })
        },
    );
    match result {
        Ok(vault) => Ok(Some(vault)),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
        Err(error) => Err(error),
    }
}

// `Ok(false)` = conflict: the stored version is the same or newer
pub fn write_vault(
    connection: &Connection,
    token_hash: &[u8; 32],
    version: i64,
    data: &[u8],
) -> rusqlite::Result<bool> {
    let stored_version = match read_vault(connection, token_hash)? {
        Some(stored) => stored.version,
        None => 0,
    };
    // Only a newer version may replace the stored one (no silent overwrite, no rollback)
    if version <= stored_version {
        return Ok(false);
    }
    connection.execute(
        "INSERT OR REPLACE INTO vaults (token_hash, version, data) VALUES (?1, ?2, ?3)",
        params![token_hash, version, data],
    )?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    const TOKEN_A: [u8; 32] = [1; 32];
    const TOKEN_B: [u8; 32] = [2; 32];

    #[test]
    fn first_upload_is_stored() {
        let connection = open(":memory:").unwrap();
        assert!(read_vault(&connection, &TOKEN_A).unwrap().is_none());

        assert!(write_vault(&connection, &TOKEN_A, 1, b"first").unwrap());

        let stored = read_vault(&connection, &TOKEN_A).unwrap().unwrap();
        assert_eq!(stored.version, 1);
        assert_eq!(stored.data, b"first");
    }

    #[test]
    fn same_or_older_version_is_a_conflict() {
        let connection = open(":memory:").unwrap();
        write_vault(&connection, &TOKEN_A, 2, b"second").unwrap();

        assert!(!write_vault(&connection, &TOKEN_A, 2, b"other").unwrap());
        assert!(!write_vault(&connection, &TOKEN_A, 1, b"old").unwrap());
        assert_eq!(
            read_vault(&connection, &TOKEN_A).unwrap().unwrap().data,
            b"second"
        );

        assert!(write_vault(&connection, &TOKEN_A, 3, b"third").unwrap());
        assert_eq!(
            read_vault(&connection, &TOKEN_A).unwrap().unwrap().data,
            b"third"
        );
    }

    #[test]
    fn tokens_do_not_share_a_vault() {
        let connection = open(":memory:").unwrap();
        write_vault(&connection, &TOKEN_A, 5, b"from A").unwrap();

        assert!(read_vault(&connection, &TOKEN_B).unwrap().is_none());
        assert!(write_vault(&connection, &TOKEN_B, 1, b"from B").unwrap());
        assert_eq!(
            read_vault(&connection, &TOKEN_A).unwrap().unwrap().data,
            b"from A"
        );
    }
}
