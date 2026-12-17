// Adyton's crypto module: thin wrappers around audited crates.
// Nothing in this file implements a cryptographic algorithm by hand.
use aes_gcm::Aes256Gcm;
use aes_gcm::aead::{Aead, KeyInit, Payload};
use argon2::{Algorithm, Argon2, Params, Version};
use bip39::{Language, Mnemonic};
use hkdf::Hkdf;
use sha2::Sha256;
use unicode_normalization::UnicodeNormalization;
use zeroize::Zeroizing;

// Argon2id settings: the second recommended option in RFC 9106 §4
const ARGON2_MEMORY_KIB: u32 = 65536; // 64 MiB
const ARGON2_PASSES: u32 = 3;
const ARGON2_LANES: u32 = 4;

// HKDF labels: each ties a derived key to one purpose
const RECOVERY_KEY_INFO: &[u8] = b"adyton/v1/recovery-key";
const SYNC_KEY_INFO: &[u8] = b"adyton/v1/sync-key";

// The nonce isn't secret: it's stored next to the ciphertext for decrypt()
pub struct Encrypted {
    pub nonce: [u8; 12],
    pub ciphertext: Vec<u8>, // ends with the 16-byte authentication tag
}

// Secure random bytes from the operating system (salts, nonces, keys)
pub fn fill_random(buffer: &mut [u8]) -> Result<(), String> {
    match getrandom::fill(buffer) {
        Ok(()) => Ok(()),
        Err(_) => Err("The system random generator failed".to_string()),
    }
}

pub fn generate_key() -> Result<Zeroizing<[u8; 32]>, String> {
    // Wrapped before it's filled, so no unwiped copy of the key is made
    let mut key = Zeroizing::new([0u8; 32]);
    fill_random(key.as_mut_slice())?;
    Ok(key)
}

// AES-256-GCM. The AAD isn't encrypted, but decrypting with a different AAD fails.
pub fn encrypt(key: &[u8; 32], plaintext: &[u8], aad: &[u8]) -> Result<Encrypted, String> {
    // A new random nonce every time. Callers can't pass one, so it never repeats.
    let mut nonce = [0u8; 12];
    fill_random(&mut nonce)?;

    let ciphertext = encrypt_with_nonce(key, &nonce, plaintext, aad)?;
    Ok(Encrypted { nonce, ciphertext })
}

// Private: only encrypt() and the official test vector choose the nonce
fn encrypt_with_nonce(
    key: &[u8; 32],
    nonce: &[u8; 12],
    plaintext: &[u8],
    aad: &[u8],
) -> Result<Vec<u8>, String> {
    let cipher = Aes256Gcm::new(key.into());
    let payload = Payload {
        msg: plaintext,
        aad,
    };

    match cipher.encrypt(nonce.into(), payload) {
        Ok(ciphertext) => Ok(ciphertext),
        Err(_) => Err("Encryption failed".to_string()),
    }
}

pub fn decrypt(
    key: &[u8; 32],
    encrypted: &Encrypted,
    aad: &[u8],
) -> Result<Zeroizing<Vec<u8>>, String> {
    let cipher = Aes256Gcm::new(key.into());
    let nonce = &encrypted.nonce;
    let payload = Payload {
        msg: &encrypted.ciphertext,
        aad,
    };

    match cipher.decrypt(nonce.into(), payload) {
        Ok(plaintext) => Ok(Zeroizing::new(plaintext)),
        // One message for every failure, so an attacker learns nothing
        Err(_) => Err("Decryption failed".to_string()),
    }
}

// Master password -> Master Key. Argon2id makes every guess cost 64 MiB of RAM.
pub fn derive_master_key(password: &str, salt: &[u8; 16]) -> Result<Zeroizing<[u8; 32]>, String> {
    // Normalised in here, so no caller can forget it
    let password = normalize_password(password);

    let params = match Params::new(ARGON2_MEMORY_KIB, ARGON2_PASSES, ARGON2_LANES, Some(32)) {
        Ok(params) => params,
        Err(_) => return Err("Invalid key derivation settings".to_string()),
    };
    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);

    let mut master_key = Zeroizing::new([0u8; 32]);
    match argon2.hash_password_into(password.as_bytes(), salt, master_key.as_mut_slice()) {
        Ok(()) => Ok(master_key),
        Err(_) => Err("Key derivation failed".to_string()),
    }
}

// NFKC: the same visible password always gives the same bytes.
// Never trims or lower-cases: spaces and capitals are part of the password.
fn normalize_password(password: &str) -> Zeroizing<String> {
    Zeroizing::new(password.nfkc().collect())
}

// Recovery entropy -> Recovery Key. No Argon2 needed: 256 random bits can't be guessed.
pub fn derive_recovery_key(entropy: &[u8; 32]) -> Result<Zeroizing<[u8; 32]>, String> {
    expand_key(entropy, RECOVERY_KEY_INFO)
}

// Vault Key -> Sync Key, used only for sync bundles (one key per purpose)
pub fn derive_sync_key(vault_key: &[u8; 32]) -> Result<Zeroizing<[u8; 32]>, String> {
    expand_key(vault_key, SYNC_KEY_INFO)
}

// HKDF-SHA256 from a random 256-bit key and a purpose label
fn expand_key(input_key: &[u8; 32], info: &[u8]) -> Result<Zeroizing<[u8; 32]>, String> {
    // No salt: the input is already uniformly random (RFC 5869 §3.1)
    let hkdf = Hkdf::<Sha256>::new(None, input_key);

    let mut output_key = Zeroizing::new([0u8; 32]);
    match hkdf.expand(info, output_key.as_mut_slice()) {
        Ok(()) => Ok(output_key),
        Err(_) => Err("Key derivation failed".to_string()),
    }
}

// New vault: 32 random bytes -> the 24 words shown to the user once
pub fn entropy_to_words(entropy: &[u8; 32]) -> Result<Zeroizing<Vec<String>>, String> {
    let mnemonic = match Mnemonic::from_entropy_in(Language::English, entropy) {
        Ok(mnemonic) => mnemonic,
        Err(_) => return Err("Could not create the recovery words".to_string()),
    };

    let mut words = Zeroizing::new(Vec::new());
    for word in mnemonic.words() {
        words.push(word.to_string());
    }
    Ok(words)
}

// Recovery: typed words -> entropy, only if every word and the checksum are right
pub fn words_to_entropy(words: &[String]) -> Result<Zeroizing<[u8; 32]>, String> {
    let mut phrase = Zeroizing::new(String::new());
    for word in words {
        phrase.push_str(word);
        phrase.push(' ');
    }
    // In place, so no unwiped copy is made. ASCII is enough: the word list is ASCII.
    phrase.make_ascii_lowercase();

    // Count words, not fields: only 24 words give the 32 bytes copied below
    if phrase.split_whitespace().count() != 24 {
        return Err("Enter all 24 words".to_string());
    }

    let mnemonic = match Mnemonic::parse_in_normalized(Language::English, &phrase) {
        Ok(mnemonic) => mnemonic,
        Err(bip39::Error::UnknownWord(index)) => {
            return Err(format!("Word {} isn't a recovery word", index + 1));
        }
        Err(_) => return Err("These words don't match. Check them for a typo".to_string()),
    };

    let entropy_bytes = Zeroizing::new(mnemonic.to_entropy());
    let mut entropy = Zeroizing::new([0u8; 32]);
    entropy.copy_from_slice(&entropy_bytes);
    Ok(entropy)
}

#[cfg(test)]
mod tests {
    use super::*;
    use argon2::{AssociatedData, ParamsBuilder};

    // Test Case 16 from the GCM specification (McGrew & Viega): AES-256 with AAD
    const TC16_KEY: &str = "feffe9928665731c6d6a8f9467308308feffe9928665731c6d6a8f9467308308";
    const TC16_NONCE: &str = "cafebabefacedbaddecaf888";
    const TC16_PLAINTEXT: &str = "d9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a721c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b39";
    const TC16_AAD: &str = "feedfacedeadbeeffeedfacedeadbeefabaddad2";
    const TC16_CIPHERTEXT: &str = "522dc1f099567d07f47f37a32a84427d643a8cdcbfe5c0c97598a2bd2555d1aa8cb08e48590dbb3da7b08b1056828838c5f61e6393ba7a0abcc9f662";
    const TC16_TAG: &str = "76fc6ece0f4e1768cddf8853bb2d551b";

    // BIP-39 reference vectors (Trezor vectors.json, linked from BIP-0039),
    // the 256-bit entries as (entropy, words)
    const BIP39_VECTORS: [(&str, &str); 5] = [
        (
            "0000000000000000000000000000000000000000000000000000000000000000",
            "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon art",
        ),
        (
            "7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f",
            "legal winner thank year wave sausage worth useful legal winner thank year wave sausage worth useful legal winner thank year wave sausage worth title",
        ),
        (
            "8080808080808080808080808080808080808080808080808080808080808080",
            "letter advice cage absurd amount doctor acoustic avoid letter advice cage absurd amount doctor acoustic avoid letter advice cage absurd amount doctor acoustic bless",
        ),
        (
            "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff",
            "zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo vote",
        ),
        (
            "68a79eaca2324873eacc50cb9c6eca8cc68ea5d936f98787c60c7ebc74e6ce7c",
            "hamster diagram private dutch cause delay private meat slide toddler razor book happy fancy gospel tennis maple dilemma loan word shrug inflict delay length",
        ),
    ];

    // "a b c" -> ["a", "b", "c"], the way the frontend sends the words
    fn split_words(phrase: &str) -> Vec<String> {
        let mut words = Vec::new();
        for word in phrase.split(' ') {
            words.push(word.to_string());
        }
        words
    }

    #[test]
    fn fill_random_fills_the_buffer_with_new_bytes_each_time() {
        let mut first = [0u8; 32];
        let mut second = [0u8; 32];

        fill_random(&mut first).unwrap();
        fill_random(&mut second).unwrap();

        // Each could fail by pure chance only 1 time in 2^256
        assert_ne!(first, [0u8; 32]);
        assert_ne!(first, second);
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
        assert_ne!(first.ciphertext, second.ciphertext);
    }

    #[test]
    fn decrypt_fails_with_a_different_aad() {
        let key = generate_key().unwrap();
        let encrypted = encrypt(&key, b"secret", b"record-1").unwrap();

        // Like copying row 1's ciphertext into row 2
        let result = decrypt(&key, &encrypted, b"record-2");

        assert!(result.is_err());
    }

    #[test]
    fn decrypt_fails_when_one_bit_is_changed() {
        let key = generate_key().unwrap();
        let mut encrypted = encrypt(&key, b"secret", b"record-1").unwrap();

        encrypted.ciphertext[0] ^= 1;
        let result = decrypt(&key, &encrypted, b"record-1");

        assert!(result.is_err());
    }

    // RFC 9106 §5.3, the official Argon2id vector. It needs a secret and
    // associated data, which Adyton doesn't use, so it tests the crate directly.
    #[test]
    fn argon2id_matches_rfc_9106_test_vector() {
        let password = [0x01u8; 32];
        let salt = [0x02u8; 16];
        let secret = [0x03u8; 8];
        let associated_data = [0x04u8; 12];
        let expected = "0d640df58d78766c08c037a34a8b53c9d01ef0452d75b65eb52520e96b01e659";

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

        let mut output = [0u8; 32];
        argon2
            .hash_password_into(&password, &salt, &mut output)
            .unwrap();

        assert_eq!(hex::encode(output), expected);
    }

    // Pins our own Argon2id settings. Expected value from OpenSSL 4.1:
    // openssl kdf -keylen 32 -kdfopt pass:"Adyton test password" -kdfopt hexsalt:000102030405060708090a0b0c0d0e0f -kdfopt iter:3 -kdfopt memcost:65536 -kdfopt lanes:4 ARGON2ID
    #[test]
    fn derive_master_key_matches_openssl_with_our_settings() {
        let mut salt = [0u8; 16];
        hex::decode_to_slice("000102030405060708090a0b0c0d0e0f", &mut salt).unwrap();
        let expected = "448605fc3ac4e82d70edde937d60ef7bf2b9e33d3fe1a051d3b03aedee32f62c";

        let key = derive_master_key("Adyton test password", &salt).unwrap();

        assert_eq!(hex::encode(*key), expected);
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

    #[test]
    fn derive_master_key_gives_the_same_key_for_both_ways_of_typing_an_accent() {
        let salt = [7u8; 16];
        let one_character = derive_master_key("caf\u{E9} au lait 2026", &salt).unwrap();
        let two_characters = derive_master_key("cafe\u{301} au lait 2026", &salt).unwrap();

        assert_eq!(*one_character, *two_characters);
    }

    // Examples from Unicode UAX #15 (Normalization Forms)
    #[test]
    fn normalize_password_follows_unicode_nfkc() {
        assert_eq!(*normalize_password("\u{FB01}"), "fi"); // "fi" ligature
        assert_eq!(*normalize_password("\u{212B}"), "\u{C5}"); // Angstrom sign -> Å
        assert_eq!(*normalize_password("e\u{301}"), "\u{E9}"); // e + accent -> é
        assert_eq!(*normalize_password("\u{FF21}"), "A"); // full-width A
    }

    #[test]
    fn normalize_password_keeps_spaces_and_capitals() {
        assert_eq!(*normalize_password(" Password "), " Password ");
    }

    // RFC 5869 Appendix A.1, Test Case 1 (with salt and info)
    #[test]
    fn hkdf_matches_rfc_5869_test_case_1() {
        let input_key = [0x0bu8; 22];
        let salt = hex::decode("000102030405060708090a0b0c").unwrap();
        let info = hex::decode("f0f1f2f3f4f5f6f7f8f9").unwrap();
        let expected =
            "3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865";

        let mut output = [0u8; 42];
        let hkdf = Hkdf::<Sha256>::new(Some(&salt), &input_key);
        hkdf.expand(&info, &mut output).unwrap();

        assert_eq!(hex::encode(output), expected);
    }

    // RFC 5869 Appendix A.3, Test Case 3 (no salt, like derive_recovery_key)
    #[test]
    fn hkdf_matches_rfc_5869_test_case_3() {
        let input_key = [0x0bu8; 22];
        let expected =
            "8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d9d201395faa4b61a96c8";

        let mut output = [0u8; 42];
        let hkdf = Hkdf::<Sha256>::new(None, &input_key);
        hkdf.expand(b"", &mut output).unwrap();

        assert_eq!(hex::encode(output), expected);
    }

    // Pins our own HKDF label. Expected value from OpenSSL 4.1:
    // openssl kdf -keylen 32 -kdfopt digest:SHA256 -kdfopt hexkey:68a79eaca2324873eacc50cb9c6eca8cc68ea5d936f98787c60c7ebc74e6ce7c -kdfopt info:adyton/v1/recovery-key HKDF
    #[test]
    fn derive_recovery_key_matches_openssl_with_our_label() {
        let mut entropy = [0u8; 32];
        hex::decode_to_slice(BIP39_VECTORS[4].0, &mut entropy).unwrap();
        let expected = "08258cd40afed4289dd0247d9dc3086105457b6fef12bcf3c1d1885c275144d8";

        let key = derive_recovery_key(&entropy).unwrap();

        assert_eq!(hex::encode(*key), expected);
    }

    // Pins the sync label. Expected value from OpenSSL 4.1 (same input key as above):
    // openssl kdf -keylen 32 -kdfopt digest:SHA256 -kdfopt hexkey:68a79eaca2324873eacc50cb9c6eca8cc68ea5d936f98787c60c7ebc74e6ce7c -kdfopt info:adyton/v1/sync-key HKDF
    #[test]
    fn derive_sync_key_matches_openssl_with_our_label() {
        let mut vault_key = [0u8; 32];
        hex::decode_to_slice(BIP39_VECTORS[4].0, &mut vault_key).unwrap();
        let expected = "989e3d96840ce0d0af9354a2c728c921b81e53188518e8730c53b8bb297d772e";

        let key = derive_sync_key(&vault_key).unwrap();

        assert_eq!(hex::encode(*key), expected);
    }

    #[test]
    fn entropy_to_words_matches_bip39_reference_vectors() {
        for (entropy_hex, phrase) in BIP39_VECTORS {
            let mut entropy = [0u8; 32];
            hex::decode_to_slice(entropy_hex, &mut entropy).unwrap();

            let words = entropy_to_words(&entropy).unwrap();

            assert_eq!(words.join(" "), phrase);
        }
    }

    #[test]
    fn words_to_entropy_matches_bip39_reference_vectors() {
        for (entropy_hex, phrase) in BIP39_VECTORS {
            let entropy = words_to_entropy(&split_words(phrase)).unwrap();

            assert_eq!(hex::encode(*entropy), entropy_hex);
        }
    }

    #[test]
    fn words_to_entropy_rejects_a_wrong_checksum() {
        // Every word is on the list, but the last one no longer fits the checksum
        let phrase = BIP39_VECTORS[0].1.replace(" art", " abandon");

        let error = words_to_entropy(&split_words(&phrase)).unwrap_err();

        assert_eq!(error, "These words don't match. Check them for a typo");
    }

    #[test]
    fn words_to_entropy_names_an_unknown_word() {
        let phrase = BIP39_VECTORS[0].1.replacen("abandon", "abandonn", 1);

        let error = words_to_entropy(&split_words(&phrase)).unwrap_err();

        assert_eq!(error, "Word 1 isn't a recovery word");
    }

    #[test]
    fn words_to_entropy_needs_exactly_24_words() {
        let mut words = split_words(BIP39_VECTORS[0].1);
        words.pop();

        let error = words_to_entropy(&words).unwrap_err();

        assert_eq!(error, "Enter all 24 words");
    }

    #[test]
    fn words_to_entropy_rejects_12_words_padded_to_24_fields() {
        // The official 12-word vector from vectors.json: valid BIP-39, but too short
        let mut words = split_words(
            "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
        );
        words.resize(24, String::new());

        let error = words_to_entropy(&words).unwrap_err();

        assert_eq!(error, "Enter all 24 words");
    }

    #[test]
    fn words_to_entropy_ignores_spaces_and_capitals() {
        let mut words = split_words(BIP39_VECTORS[0].1);
        words[0] = "  ABANDON ".to_string();

        let entropy = words_to_entropy(&words).unwrap();

        assert_eq!(*entropy, [0u8; 32]);
    }
}
