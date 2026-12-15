// Password strength: the same score as src/utils/passwordStrength.ts, which still
// drives the live meter while typing. Change both together.
use crate::types::StrengthSummary;

// Only score and label leave this file: the entropy estimate would hint at the length
pub fn evaluate_strength(password: &str) -> StrengthSummary {
    if password.is_empty() {
        return summary(1);
    }

    // How many different characters an attacker would have to try per position
    let mut pool = 0.0;
    let mut classes = 0;
    if password
        .chars()
        .any(|character| character.is_ascii_lowercase())
    {
        pool += 26.0;
        classes += 1;
    }
    if password
        .chars()
        .any(|character| character.is_ascii_uppercase())
    {
        pool += 26.0;
        classes += 1;
    }
    if password.chars().any(|character| character.is_ascii_digit()) {
        pool += 10.0;
        classes += 1;
    }
    if password
        .chars()
        .any(|character| !character.is_ascii_alphanumeric())
    {
        pool += 32.0;
        classes += 1;
    }

    // Characters, not bytes: "ą" is one character but two bytes
    let length = password.chars().count();
    // Repeats count less: "aaaaaaaaaa" is not 10 characters of randomness
    let effective_length = f64::min(length as f64, count_unique_chars(password) as f64 * 1.4);
    let entropy_bits = (effective_length * f64::log2(pool)).round();

    let score = if length < 10 || (length < 16 && classes < 2) {
        1
    } else if length >= 14 && entropy_bits >= 72.0 {
        4
    } else if length >= 12 && entropy_bits >= 56.0 {
        3
    } else {
        2
    };
    summary(score)
}

// An empty password isn't weak, it's missing
pub fn is_weak(password: &str) -> bool {
    if password.is_empty() {
        return false;
    }
    evaluate_strength(password).score <= 2
}

fn summary(score: u8) -> StrengthSummary {
    let label = match score {
        1 => "Weak",
        2 => "Fair",
        3 => "Good",
        _ => "Strong",
    };
    StrengthSummary {
        score,
        label: label.to_string(),
    }
}

// Counted without a copy: a HashSet would keep the password's characters in RAM, unwiped
fn count_unique_chars(password: &str) -> usize {
    let mut count = 0;
    for (index, character) in password.char_indices() {
        // index comes from char_indices, so it is always a character boundary (no panic)
        let earlier = &password[..index];
        if !earlier.contains(character) {
            count += 1;
        }
    }
    count
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evaluate_strength_matches_the_typescript_checker() {
        // Expected values: the TS evaluatePasswordStrength, run with bun on 15.12.2026
        let cases = [
            ("", 1, "Weak"),
            ("short1!", 1, "Weak"),
            ("abcdefghijkl", 1, "Weak"),
            ("abcdefghijklmnop", 4, "Strong"),
            ("Password123!", 3, "Good"),
            ("Tr0ub4dor&3", 2, "Fair"),
            ("correct horse battery staple", 4, "Strong"),
            ("aaaaaaaaaaaaaaaaaaaa", 2, "Fair"),
            ("zażółćgęśląjaźń", 4, "Strong"),
            ("Abcdefghij12", 3, "Good"),
            ("Abcdefghijk1!xyz", 4, "Strong"),
            ("🔒🔒🔒🔒🔒Ab1", 1, "Weak"),
        ];

        for (password, score, label) in cases {
            let result = evaluate_strength(password);
            // The third argument is printed if the assert fails: which case broke
            assert_eq!(result.score, score, "{password}");
            assert_eq!(result.label, label, "{password}");
        }
    }

    #[test]
    fn is_weak_means_weak_or_fair_but_not_empty() {
        assert!(!is_weak(""));
        assert!(is_weak("Tr0ub4dor&3"));
        assert!(!is_weak("Password123!"));
    }

    #[test]
    fn count_unique_chars_counts_each_character_once() {
        assert_eq!(count_unique_chars("aaaa"), 1);
        assert_eq!(count_unique_chars("abcabc"), 3);
        assert_eq!(count_unique_chars("ąąż"), 2);
        assert_eq!(count_unique_chars("🔒🔒A"), 2);
    }
}
