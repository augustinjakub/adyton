use crate::generator;

// u32, so serde already refuses -1 or 1.5 from JS
#[tauri::command]
pub fn generate_password(word_count: u32) -> Result<String, String> {
    generator::generate_passphrase(word_count)
}
