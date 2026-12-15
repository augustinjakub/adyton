// The structs that cross the IPC boundary, in both directions (see vault.ts).
// Only what is listed here can ever reach the webview.
use serde::{Deserialize, Serialize};
use zeroize::Zeroize;

// camelCase so the JSON keys match TS: is_unlocked -> isUnlocked
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultStatus {
    pub exists: bool,
    pub is_unlocked: bool,
}

// Goes out in the item detail (Step 4). Only score and label: see strength.rs
#[derive(Serialize)]
pub struct StrengthSummary {
    pub score: u8,
    pub label: String,
}

// Comes in from the webview: one answer of the 3-word check
#[derive(Deserialize)]
pub struct WordCheck {
    pub position: usize,
    pub word: String,
}

// Recovery words are part of the secret: wipe them however the command ends
impl Drop for WordCheck {
    fn drop(&mut self) {
        self.word.zeroize();
    }
}
