// The structs that cross the IPC boundary, in both directions (see vault.ts).
// Only what is listed here can ever reach the webview.
use serde::{Deserialize, Serialize};
use zeroize::{Zeroize, ZeroizeOnDrop};

// camelCase so the JSON keys match TS: is_unlocked -> isUnlocked
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultStatus {
    pub exists: bool,
    pub is_unlocked: bool,
}

// Goes out in the item detail. Only score and label: see strength.rs
#[derive(Serialize)]
pub struct StrengthSummary {
    pub score: u8,
    pub label: String,
}

// Out, for the list. No password and no notes: the list never needs them
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultItemSummary {
    pub id: String,
    pub title: String,
    pub username: String,
    pub website: String,
    pub is_favorite: bool,
    pub is_reused: bool,
    pub is_weak: bool,
    pub updated_at: i64,
    pub deleted_at: Option<i64>, // None -> null in JS
}

// Out, for the inspector: the summary fields again (Rust has no TS `&`) plus the
// details. Still no password field, so serde can't send one by mistake.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultItemDetail {
    pub id: String,
    pub title: String,
    pub username: String,
    pub website: String,
    pub is_favorite: bool,
    pub is_reused: bool,
    pub is_weak: bool,
    pub updated_at: i64,
    pub deleted_at: Option<i64>,
    pub notes: String,
    pub created_at: i64,
    pub strength: Option<StrengthSummary>, // None = the item has no password
    pub reused_with: Vec<ReusedSibling>,
}

// Another item with the same password: only what the callout shows
#[derive(Serialize)]
pub struct ReusedSibling {
    pub id: String,
    pub title: String,
}

// In, from the item form. Holds the typed password: every field is wiped on drop
#[derive(Deserialize, Zeroize, ZeroizeOnDrop)]
#[serde(rename_all = "camelCase")]
pub struct VaultItemInput {
    pub title: String,
    pub username: String,
    pub password: String,
    pub website: String,
    pub notes: String,
    pub is_favorite: bool,
}

// Comes in from the webview: one answer of the 3-word check.
// Recovery words are part of the secret: wiped however the command ends
#[derive(Deserialize, Zeroize, ZeroizeOnDrop)]
pub struct WordCheck {
    pub position: usize,
    pub word: String,
}

// Both directions: out from get_settings, in to update_settings. The same JSON
// is what settings.rs stores (encrypted), so these names are a disk format too.
// Nothing secret, so no Zeroize.
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub auto_lock_minutes: u32, // 0 = never
    pub clipboard_clear_seconds: u32,
}

// Out to Settings: the server and the code, so other devices can join.
// The code reaches JS by design (it's shown on screen); the Rust copy is wiped.
#[derive(Serialize, Zeroize, ZeroizeOnDrop)]
#[serde(rename_all = "camelCase")]
pub struct SyncSettings {
    pub server_url: String,
    pub sync_code: String,
}
