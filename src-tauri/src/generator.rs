// The password generator: EFF words, each followed by a digit or a symbol.
// Same rules as the old TS generatePassphrase, so the result looks the same.
use crate::crypto;

// Built into the app at compile time: no file to read (or swap) at runtime
const EFF_WORDLIST: &str = include_str!("../assets/eff-wordlist.txt");

const MIN_WORDS: u32 = 3;
const MAX_WORDS: u32 = 8;

const DIGITS: &str = "0123456789";
const SYMBOLS: &str = "!@#$%&*?";
const EXTRAS: &str = "0123456789!@#$%&*?";

// 4 random bytes can hold 2^32 different values
const FOUR_BYTE_VALUES: u64 = 1 << 32;

// Each word gets a digit or symbol after it, at least one of each,
// so the passphrase passes most sites' password rules
pub fn generate_passphrase(word_count: u32) -> Result<String, String> {
    // The backend checks the range itself, not only the slider in the UI
    if !(MIN_WORDS..=MAX_WORDS).contains(&word_count) {
        return Err("Word count must be between 3 and 8".to_string());
    }
    let words: Vec<&str> = EFF_WORDLIST.split_whitespace().collect();
    let count = word_count as usize;

    // Two different places: one gets a digit, the other a symbol
    let digit_index = random_below(count)?;
    let mut symbol_index = random_below(count)?;
    if symbol_index == digit_index {
        symbol_index = (digit_index + 1) % count;
    }

    let mut parts: Vec<String> = Vec::new();
    for index in 0..count {
        let word = words[random_below(words.len())?];
        let suffix = if index == digit_index {
            random_char(DIGITS)?
        } else if index == symbol_index {
            random_char(SYMBOLS)?
        } else {
            random_char(EXTRAS)?
        };
        parts.push(format!("{word}{suffix}"));
    }
    Ok(parts.join("-"))
}

fn random_char(characters: &str) -> Result<char, String> {
    let index = random_below(characters.len())?;
    // ASCII only, so one byte is one character
    Ok(characters.as_bytes()[index] as char)
}

// A fair number from 0 to max - 1. `value % max` alone would favour the small
// numbers (modulo bias), so values at or above the last full multiple of max
// are thrown away and drawn again (NIST SP 800-90A, A.5.1, the discard method).
// Callers pass a list length or a word count, never 0.
fn random_below(max: usize) -> Result<usize, String> {
    let max = max as u64;
    let limit = FOUR_BYTE_VALUES / max * max;
    loop {
        let mut bytes = [0u8; 4];
        crypto::fill_random(&mut bytes)?;
        let value = u32::from_le_bytes(bytes) as u64;
        if value < limit {
            return Ok((value % max) as usize);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wordlist_is_the_whole_eff_long_list() {
        // EFF long list: 6^5 = 7 776 words (five dice), "abacus" to "zoom"
        let words: Vec<&str> = EFF_WORDLIST.split_whitespace().collect();
        assert_eq!(words.len(), 7776);
        assert_eq!(words[0], "abacus");
        assert_eq!(words[7775], "zoom");
    }

    #[test]
    fn word_count_outside_3_to_8_is_refused() {
        assert!(generate_passphrase(0).is_err());
        assert!(generate_passphrase(2).is_err());
        assert!(generate_passphrase(9).is_err());
        assert!(generate_passphrase(3).is_ok());
        assert!(generate_passphrase(8).is_ok());
    }

    #[test]
    fn passphrase_has_list_words_a_digit_and_a_symbol() {
        let words: Vec<&str> = EFF_WORDLIST.split_whitespace().collect();
        for word_count in MIN_WORDS..=MAX_WORDS {
            let passphrase = generate_passphrase(word_count).unwrap();

            // Split at the suffixes, not at "-": four EFF words have a hyphen (t-shirt)
            let parts: Vec<&str> = passphrase
                .split_terminator(|character: char| EXTRAS.contains(character))
                .collect();
            assert_eq!(parts.len(), word_count as usize);
            for part in parts {
                assert!(words.contains(&part.trim_start_matches('-')));
            }

            assert!(
                passphrase
                    .chars()
                    .any(|character| DIGITS.contains(character))
            );
            assert!(
                passphrase
                    .chars()
                    .any(|character| SYMBOLS.contains(character))
            );
        }
    }

    #[test]
    fn random_below_stays_in_range_and_hits_every_value() {
        let mut seen = [false; 3];
        for _ in 0..300 {
            let value = random_below(3).unwrap();
            assert!(value < 3);
            seen[value] = true;
        }
        assert_eq!(seen, [true, true, true]);
    }
}
