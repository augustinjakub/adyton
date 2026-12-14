// Key slots: the Vault Key encrypted ("wrapped") with an unlock key.
// Each slot's label is the AAD, so one slot can't be swapped for the other.
use zeroize::Zeroizing;

use crate::crypto::{self, Encrypted};

pub const MASTER_SLOT_LABEL: &[u8] = b"adyton/v1/master-slot";
pub const RECOVERY_SLOT_LABEL: &[u8] = b"adyton/v1/recovery-slot";

// kek = the key that opens this slot: the Master Key or the Recovery Key
pub fn wrap_vault_key(
    kek: &[u8; 32],
    vault_key: &[u8; 32],
    label: &[u8],
) -> Result<Encrypted, String> {
    crypto::encrypt(kek, vault_key, label)
}

pub fn unwrap_vault_key(
    kek: &[u8; 32],
    slot: &Encrypted,
    label: &[u8],
) -> Result<Zeroizing<[u8; 32]>, String> {
    let plaintext = crypto::decrypt(kek, slot, label)?;

    // Only a bug could store another length, but copy_from_slice would panic
    if plaintext.len() != 32 {
        return Err("The vault file is damaged".to_string());
    }

    let mut vault_key = Zeroizing::new([0u8; 32]);
    vault_key.copy_from_slice(&plaintext);
    Ok(vault_key)
}

#[cfg(test)]
mod tests {
    use super::*;

    // The whole design in one test: the password and the recovery words
    // open the same Vault Key, each through its own slot
    #[test]
    fn password_and_recovery_words_open_the_same_vault_key() {
        let vault_key = crypto::generate_key().unwrap();
        let salt = [7u8; 16];
        let entropy = crypto::generate_key().unwrap();
        let words = crypto::entropy_to_words(&entropy).unwrap();

        // Setup: wrap the Vault Key in both slots
        let master_key = crypto::derive_master_key("correct horse battery", &salt).unwrap();
        let recovery_key = crypto::derive_recovery_key(&entropy).unwrap();
        let master_slot = wrap_vault_key(&master_key, &vault_key, MASTER_SLOT_LABEL).unwrap();
        let recovery_slot = wrap_vault_key(&recovery_key, &vault_key, RECOVERY_SLOT_LABEL).unwrap();

        // Later: unlock with the password, or recover with the typed words
        let unlock_key = crypto::derive_master_key("correct horse battery", &salt).unwrap();
        let typed_entropy = crypto::words_to_entropy(&words).unwrap();
        let typed_recovery_key = crypto::derive_recovery_key(&typed_entropy).unwrap();

        let from_password = unwrap_vault_key(&unlock_key, &master_slot, MASTER_SLOT_LABEL).unwrap();
        let from_words =
            unwrap_vault_key(&typed_recovery_key, &recovery_slot, RECOVERY_SLOT_LABEL).unwrap();

        assert_eq!(*from_password, *vault_key);
        assert_eq!(*from_words, *vault_key);
    }

    // A wrong password gives a wrong Master Key, so this is the "wrong password" case
    #[test]
    fn a_wrong_key_cannot_open_a_slot() {
        let right_key = crypto::generate_key().unwrap();
        let wrong_key = crypto::generate_key().unwrap();
        let vault_key = crypto::generate_key().unwrap();
        let slot = wrap_vault_key(&right_key, &vault_key, MASTER_SLOT_LABEL).unwrap();

        let result = unwrap_vault_key(&wrong_key, &slot, MASTER_SLOT_LABEL);

        assert!(result.is_err());
    }

    #[test]
    fn a_master_slot_cannot_be_opened_as_a_recovery_slot() {
        let key = crypto::generate_key().unwrap();
        let vault_key = crypto::generate_key().unwrap();
        let slot = wrap_vault_key(&key, &vault_key, MASTER_SLOT_LABEL).unwrap();

        // Same key, but the label in the AAD doesn't match
        let result = unwrap_vault_key(&key, &slot, RECOVERY_SLOT_LABEL);

        assert!(result.is_err());
    }
}
