// Adyton's crypto module: thin wrappers around audited crates.
// Nothing in this file implements a cryptographic algorithm by hand.
use aes_gcm::aead::{Aead, KeyInit, Payload};
use aes_gcm::Aes256Gcm;
use argon2::{Algorithm, Argon2, Params, Version};
use zeroize::Zeroizing;

// Argon2id parameters: RFC 9106 §4, the second recommended option (for when
// 2 GiB of memory per guess is too much). B2 also stores them in the vault header.
const ARGON2_MEMORY_KIB: u32 = 65536; // 64 MiB
const ARGON2_PASSES: u32 = 3;
const ARGON2_LANES: u32 = 4;

// What encrypt() gives back. The nonce isn't secret: it's stored next to
// the ciphertext, because decrypt() needs the same one.
pub struct Encrypted {
    pub nonce: [u8; 12],
    // The encrypted bytes with the 16-byte authentication tag at the end
    pub ciphertext: Vec<u8>,
}

// Fills the buffer with secure random bytes from the operating system.
// Used for every salt, nonce and new key, so they can't be predicted.
pub fn fill_random(buffer: &mut [u8]) -> Result<(), String> {
    match getrandom::fill(buffer) {
        Ok(()) => Ok(()),
        Err(_) => Err("The system random generator failed".to_string()),
    }
}

// A new random 256-bit key (e.g. the Vault Key). Zeroizing overwrites it
// with zeros when it's dropped, so it doesn't stay behind in freed memory.
pub fn generate_key() -> Result<Zeroizing<[u8; 32]>, String> {
    // Wrap first, then fill in place: filling a plain array and wrapping it
    // afterwards would copy it and leave an unwiped copy behind
    let mut key = Zeroizing::new([0u8; 32]);
    fill_random(key.as_mut_slice())?;
    Ok(key)
}

// AES-256-GCM (NIST SP 800-38D). The AAD isn't encrypted but is bound to the
// ciphertext: decrypting with a different AAD fails.
pub fn encrypt(key: &[u8; 32], plaintext: &[u8], aad: &[u8]) -> Result<Encrypted, String> {
    // A fresh random nonce on every call. Callers can't pass their own,
    // so a nonce can never be reused with the same key.
    let mut nonce = [0u8; 12];
    fill_random(&mut nonce)?;

    let ciphertext = encrypt_with_nonce(key, &nonce, plaintext, aad)?;
    Ok(Encrypted { nonce, ciphertext })
}

// Private (no `pub`): only encrypt() and the official test vector use a
// fixed nonce.
fn encrypt_with_nonce(
    key: &[u8; 32],
    nonce: &[u8; 12],
    plaintext: &[u8],
    aad: &[u8],
) -> Result<Vec<u8>, String> {
    let cipher = Aes256Gcm::new(key.into());
    let payload = Payload { msg: plaintext, aad };

    match cipher.encrypt(nonce.into(), payload) {
        Ok(ciphertext) => Ok(ciphertext),
        Err(_) => Err("Encryption failed".to_string()),
    }
}

// The plaintext comes back wrapped in Zeroizing: decrypted secrets (a Vault
// Key, a password) are wiped as soon as the caller drops them.
pub fn decrypt(
    key: &[u8; 32],
    encrypted: &Encrypted,
    aad: &[u8],
) -> Result<Zeroizing<Vec<u8>>, String> {
    let cipher = Aes256Gcm::new(key.into());
    let nonce = &encrypted.nonce;
    let payload = Payload { msg: &encrypted.ciphertext, aad };

    match cipher.decrypt(nonce.into(), payload) {
        Ok(plaintext) => Ok(Zeroizing::new(plaintext)),
        // Wrong key, changed bytes or wrong AAD: one message for all, so an
        // attacker learns nothing about which part was wrong
        Err(_) => Err("Decryption failed".to_string()),
    }
}

// Master password + salt -> Master Key (the KEK that opens the Master Slot).
// Argon2id is slow and memory-hungry on purpose: every guess an attacker
// makes costs 64 MiB of RAM and 3 passes over it.
pub fn derive_master_key(password: &str, salt: &[u8; 16]) -> Result<Zeroizing<[u8; 32]>, String> {
    let params = match Params::new(ARGON2_MEMORY_KIB, ARGON2_PASSES, ARGON2_LANES, Some(32)) {
        Ok(params) => params,
        Err(_) => return Err("Invalid key derivation settings".to_string()),
    };
    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);

    // Wrap first, then fill in place (same reason as in generate_key)
    let mut master_key = Zeroizing::new([0u8; 32]);
    match argon2.hash_password_into(password.as_bytes(), salt, master_key.as_mut_slice()) {
        Ok(()) => Ok(master_key),
        Err(_) => Err("Key derivation failed".to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use argon2::{AssociatedData, ParamsBuilder};

    // Test Case 16 from the GCM specification (McGrew & Viega, submitted to
    // NIST): AES-256, 96-bit nonce, 60-byte plaintext, 20-byte AAD.
    const TC16_KEY: &str = "feffe9928665731c6d6a8f9467308308feffe9928665731c6d6a8f9467308308";
    const TC16_NONCE: &str = "cafebabefacedbaddecaf888";
    const TC16_PLAINTEXT: &str = "d9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a721c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b39";
    const TC16_AAD: &str = "feedfacedeadbeeffeedfacedeadbeefabaddad2";
    const TC16_CIPHERTEXT: &str = "522dc1f099567d07f47f37a32a84427d643a8cdcbfe5c0c97598a2bd2555d1aa8cb08e48590dbb3da7b08b1056828838c5f61e6393ba7a0abcc9f662";
    const TC16_TAG: &str = "76fc6ece0f4e1768cddf8853bb2d551b";


    #[test]
    fn fill_random_fills_the_buffer_with_new_bytes_each_time() -> Result<(), String> {
        let mut first = [0u8; 32];
        let mut second = [0u8; 32];

        fill_random(&mut first)?;
        fill_random(&mut second)?;

        // The buffer was really written (32 zero bytes by chance: 1 in 2^256)
        assert_ne!(first, [0u8; 32]);
        // Two calls never give the same bytes (same odds)
        assert_ne!(first, second);
        Ok(())
    }

    #[test]
    fn generate_key_gives_a_new_key_each_time() {
        let first = generate_key().unwrap();
        let second = generate_key().unwrap();

        assert_ne!(*first, [0u8; 32]);
        assert_ne!(*first, *second);
    }

    #[test]
    fn encrypt_matches_gcm_spec_test_case_16() {
        let mut key = [0u8; 32];
        let mut nonce = [0u8; 12];
        hex::decode_to_slice(TC16_KEY, &mut key).unwrap();
        hex::decode_to_slice(TC16_NONCE, &mut nonce).unwrap();
        let plaintext = hex::decode(TC16_PLAINTEXT).unwrap();
        let aad = hex::decode(TC16_AAD).unwrap();

        let result = encrypt_with_nonce(&key, &nonce, &plaintext, &aad).unwrap();

        // Our output must be the official ciphertext followed by the official tag
        let expected = hex::decode(format!("{TC16_CIPHERTEXT}{TC16_TAG}")).unwrap();
        assert_eq!(result, expected);
    }

    #[test]
    fn decrypt_matches_gcm_spec_test_case_16() {
        let mut key = [0u8; 32];
        let mut nonce = [0u8; 12];
        hex::decode_to_slice(TC16_KEY, &mut key).unwrap();
        hex::decode_to_slice(TC16_NONCE, &mut nonce).unwrap();
        let aad = hex::decode(TC16_AAD).unwrap();
        let ciphertext = hex::decode(format!("{TC16_CIPHERTEXT}{TC16_TAG}")).unwrap();
        let encrypted = Encrypted { nonce, ciphertext };

        let plaintext = decrypt(&key, &encrypted, &aad).unwrap();

        // *plaintext: look inside the Zeroizing wrapper at the Vec it holds
        assert_eq!(*plaintext, hex::decode(TC16_PLAINTEXT).unwrap());
    }

    #[test]
    fn encrypt_then_decrypt_gives_the_original_back() {
        let key = generate_key().unwrap();
        let encrypted = encrypt(&key, b"correct horse", b"record-id").unwrap();

        let plaintext = decrypt(&key, &encrypted, b"record-id").unwrap();

        assert_eq!(*plaintext, b"correct horse");
    }

    #[test]
    fn encrypt_uses_a_new_nonce_every_time() {
        let key = generate_key().unwrap();
        let first = encrypt(&key, b"same text", b"").unwrap();
        let second = encrypt(&key, b"same text", b"").unwrap();

        assert_ne!(first.nonce, second.nonce);
        // A new nonce also means a different ciphertext for the same text
        assert_ne!(first.ciphertext, second.ciphertext);
    }

    #[test]
    fn decrypt_fails_with_a_different_aad() {
        let key = generate_key().unwrap();
        let encrypted = encrypt(&key, b"secret", b"record-1").unwrap();

        // Like copying row 1's ciphertext into row 2 of the database
        let result = decrypt(&key, &encrypted, b"record-2");

        assert!(result.is_err());
    }

    #[test]
    fn decrypt_fails_when_one_bit_is_changed() {
        let key = generate_key().unwrap();
        let mut encrypted = encrypt(&key, b"secret", b"record-1").unwrap();

        // Flip the lowest bit of the first byte, like a corrupted or edited file
        encrypted.ciphertext[0] ^= 1;
        let result = decrypt(&key, &encrypted, b"record-1");

        assert!(result.is_err());
    }

    // RFC 9106 §5.3, the official Argon2id test vector. It also uses a secret
    // and associated data, which Adyton doesn't, so this test calls the crate
    // directly with the same algorithm (Argon2id) and version (0x13) that
    // derive_master_key uses. It proves the library is RFC 9106 Argon2id.
    #[test]
    fn argon2id_matches_rfc_9106_test_vector() {
        let password = [0x01u8; 32];
        let salt = [0x02u8; 16];
        let secret = [0x03u8; 8];
        let associated_data = [0x04u8; 12];
        let expected_tag = "0d640df58d78766c08c037a34a8b53c9d01ef0452d75b65eb52520e96b01e659";

        let params = ParamsBuilder::new()
            .m_cost(32)
            .t_cost(3)
            .p_cost(4)
            .output_len(32)
            .data(AssociatedData::new(&associated_data).unwrap())
            .build()
            .unwrap();
        let argon2 =
            Argon2::new_with_secret(&secret, Algorithm::Argon2id, Version::V0x13, params).unwrap();

        let mut tag = [0u8; 32];
        argon2.hash_password_into(&password, &salt, &mut tag).unwrap();

        assert_eq!(hex::encode(tag), expected_tag);
    }

    #[test]
    fn derive_master_key_gives_the_same_key_for_the_same_password_and_salt() {
        let salt = [7u8; 16];
        let first = derive_master_key("correct horse battery", &salt).unwrap();
        let second = derive_master_key("correct horse battery", &salt).unwrap();

        // This is what makes unlocking work: same input, same key
        assert_eq!(*first, *second);
    }

    #[test]
    fn derive_master_key_gives_a_different_key_for_a_different_salt() {
        let first = derive_master_key("correct horse battery", &[7u8; 16]).unwrap();
        let second = derive_master_key("correct horse battery", &[8u8; 16]).unwrap();

        assert_ne!(*first, *second);
    }

    #[test]
    fn derive_master_key_gives_a_different_key_for_a_different_password() {
        let salt = [7u8; 16];
        let first = derive_master_key("correct horse battery", &salt).unwrap();
        let second = derive_master_key("correct horse batterz", &salt).unwrap();

        assert_ne!(*first, *second);
    }
}
