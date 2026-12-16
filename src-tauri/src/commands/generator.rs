// The password generator. Needs no vault state: it only uses the OS RNG.
use crate::generator;

// u32: serde refuses -1 or 1.5 from JS before this runs (an Err, no panic)
#[tauri::command]
pub fn generate_password(word_count: u32) -> Result<String, String> {
    generator::generate_passphrase(word_count)
}
