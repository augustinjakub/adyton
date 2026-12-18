// Everything that crosses IPC (matches vault.ts). Nothing else can reach the webview
use serde::{Deserialize, Serialize};
use zeroize::{Zeroize, ZeroizeOnDrop};

// camelCase so the keys match TS, is_unlocked becomes isUnlocked
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultStatus {
    pub exists: bool,
    pub is_unlocked: bool,
}

#[derive(Serialize)]
pub struct StrengthSummary {
    pub score: u8,
    pub label: String,
}

// For the list, no password and no notes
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
    pub deleted_at: Option<i64>, // None is null in JS
}

// For the inspector. No password field, so serde can't send one by mistake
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

// Another item with the same password
#[derive(Serialize)]
pub struct ReusedSibling {
    pub id: String,
    pub title: String,
}

// From the item form. Holds the typed password, so it's wiped on drop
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

// One answer of the 3-word check. Wiped on drop, the words are secret
#[derive(Deserialize, Zeroize, ZeroizeOnDrop)]
pub struct WordCheck {
    pub position: usize,
    pub word: String,
}

// Also stored encrypted on disk, so renaming a field breaks old settings
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub auto_lock_minutes: u32, // 0 = never
    pub clipboard_clear_seconds: u32,
}

// Shown in Settings so other devices can join. The Rust copy is wiped
#[derive(Serialize, Zeroize, ZeroizeOnDrop)]
#[serde(rename_all = "camelCase")]
pub struct SyncSettings {
    pub server_url: String,
    pub sync_code: String,
}
