// A sync bundle is what the server stores: a readable header (everything a new
// device needs to unlock) followed by the whole vault.db file, encrypted with
// the Sync Key. The header is the AAD, so no byte of it can change unnoticed.
use zeroize::Zeroizing;

use crate::crypto::{self, Encrypted};

// Header layout: version (8) | salt (16) | Master Slot nonce (12) | Master Slot ciphertext (48)
const HEADER_LENGTH: usize = 84;
// The Master Slot = the 32-byte Vault Key + the 16-byte GCM tag
const MASTER_SLOT_LENGTH: usize = 48;
const NONCE_LENGTH: usize = 12;

const DAMAGED: &str = "The sync data is damaged";

pub struct BundleHeader {
    pub version: u64,
    pub salt: [u8; 16],
    pub master_slot: Encrypted,
}

// Only built after the GCM tag has checked the header and the file together
pub struct OpenedBundle {
    pub header: BundleHeader,
    pub vault_file: Zeroizing<Vec<u8>>,
}

pub fn seal_bundle(
    vault_key: &[u8; 32],
    header: &BundleHeader,
    vault_file: &[u8],
) -> Result<Vec<u8>, String> {
    let header_bytes = header_to_bytes(header)?;
    let sync_key = crypto::derive_sync_key(vault_key)?;
    // The header as AAD: readable on the server, but bound to the encrypted file
    let encrypted = crypto::encrypt(&sync_key, vault_file, &header_bytes)?;

    let mut bundle = header_bytes;
    bundle.extend_from_slice(&encrypted.nonce);
    bundle.extend_from_slice(&encrypted.ciphertext);
    Ok(bundle)
}

// No key needed: a new device reads the salt and the Master Slot to unlock.
// Nothing here is checked yet; only open_bundle's result can be trusted.
pub fn read_bundle_header(bundle: &[u8]) -> Result<BundleHeader, String> {
    // Checked first, so the slices below can't run past the end (a panic)
    if bundle.len() < HEADER_LENGTH + NONCE_LENGTH {
        return Err(DAMAGED.to_string());
    }
    let version_bytes: [u8; 8] = match bundle[0..8].try_into() {
        Ok(bytes) => bytes,
        Err(_) => return Err(DAMAGED.to_string()),
    };
    let salt: [u8; 16] = match bundle[8..24].try_into() {
        Ok(salt) => salt,
        Err(_) => return Err(DAMAGED.to_string()),
    };
    let slot_nonce: [u8; 12] = match bundle[24..36].try_into() {
        Ok(nonce) => nonce,
        Err(_) => return Err(DAMAGED.to_string()),
    };

    Ok(BundleHeader {
        version: u64::from_be_bytes(version_bytes),
        salt,
        master_slot: Encrypted {
            nonce: slot_nonce,
            ciphertext: bundle[36..HEADER_LENGTH].to_vec(),
        },
    })
}

pub fn open_bundle(vault_key: &[u8; 32], bundle: &[u8]) -> Result<OpenedBundle, String> {
    let header = read_bundle_header(bundle)?;
    let nonce: [u8; 12] = match bundle[HEADER_LENGTH..HEADER_LENGTH + NONCE_LENGTH].try_into() {
        Ok(nonce) => nonce,
        Err(_) => return Err(DAMAGED.to_string()),
    };
    let encrypted = Encrypted {
        nonce,
        ciphertext: bundle[HEADER_LENGTH + NONCE_LENGTH..].to_vec(),
    };

    let sync_key = crypto::derive_sync_key(vault_key)?;
    // Fails if any byte of the header, the nonce or the file changed, or the key is another vault's
    match crypto::decrypt(&sync_key, &encrypted, &bundle[..HEADER_LENGTH]) {
        Ok(vault_file) => Ok(OpenedBundle { header, vault_file }),
        Err(_) => Err("The sync data is damaged or belongs to another vault".to_string()),
    }
}

fn header_to_bytes(header: &BundleHeader) -> Result<Vec<u8>, String> {
    // Any other length would shift every byte after it
    if header.master_slot.ciphertext.len() != MASTER_SLOT_LENGTH {
        return Err(DAMAGED.to_string());
    }
    let mut bytes = Vec::with_capacity(HEADER_LENGTH);
    // Big-endian: the same byte order on every computer
    bytes.extend_from_slice(&header.version.to_be_bytes());
    bytes.extend_from_slice(&header.salt);
    bytes.extend_from_slice(&header.master_slot.nonce);
    bytes.extend_from_slice(&header.master_slot.ciphertext);
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    const VAULT_KEY: [u8; 32] = [7u8; 32];
    const VAULT_FILE: &[u8] = b"pretend this is the vault.db file";

    fn test_header() -> BundleHeader {
        BundleHeader {
            version: 5,
            salt: [1u8; 16],
            master_slot: Encrypted {
                nonce: [2u8; 12],
                ciphertext: vec![3u8; 48],
            },
        }
    }

    #[test]
    fn open_gives_back_the_header_and_the_file() {
        let bundle = seal_bundle(&VAULT_KEY, &test_header(), VAULT_FILE).unwrap();

        let opened = open_bundle(&VAULT_KEY, &bundle).unwrap();

        assert_eq!(opened.header.version, 5);
        assert_eq!(opened.header.salt, [1u8; 16]);
        assert_eq!(opened.header.master_slot.nonce, [2u8; 12]);
        assert_eq!(opened.header.master_slot.ciphertext, vec![3u8; 48]);
        assert_eq!(opened.vault_file.as_slice(), VAULT_FILE);
    }

    #[test]
    fn the_header_is_readable_without_the_key_but_the_file_is_not() {
        let bundle = seal_bundle(&VAULT_KEY, &test_header(), VAULT_FILE).unwrap();

        let header = read_bundle_header(&bundle).unwrap();

        assert_eq!(header.version, 5);
        assert_eq!(header.salt, [1u8; 16]);
        // windows(n) = every run of n bytes in a row: is the file anywhere in the bundle?
        assert!(
            !bundle
                .windows(VAULT_FILE.len())
                .any(|window| window == VAULT_FILE)
        );
    }

    #[test]
    fn any_changed_byte_is_refused() {
        let bundle = seal_bundle(&VAULT_KEY, &test_header(), VAULT_FILE).unwrap();
        // version, salt, slot nonce, slot ciphertext, sync nonce, the encrypted file
        let positions = [7, 8, 24, 36, 84, bundle.len() - 1];

        for position in positions {
            let mut changed = bundle.clone();
            changed[position] ^= 1;
            assert!(open_bundle(&VAULT_KEY, &changed).is_err());
        }
    }

    #[test]
    fn another_vault_key_is_refused() {
        let bundle = seal_bundle(&VAULT_KEY, &test_header(), VAULT_FILE).unwrap();

        assert!(open_bundle(&[8u8; 32], &bundle).is_err());
    }

    #[test]
    fn a_short_bundle_is_an_error_not_a_panic() {
        assert!(read_bundle_header(&[0u8; 10]).is_err());
        assert!(open_bundle(&VAULT_KEY, &[0u8; 95]).is_err());
        // Header + nonce but no ciphertext: not even a tag to check
        assert!(open_bundle(&VAULT_KEY, &[0u8; 96]).is_err());
    }

    #[test]
    fn a_master_slot_of_the_wrong_length_is_refused() {
        let mut header = test_header();
        header.master_slot.ciphertext = vec![3u8; 47];

        assert!(seal_bundle(&VAULT_KEY, &header, VAULT_FILE).is_err());
    }
}
