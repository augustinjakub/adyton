// The structs that cross the IPC boundary, one per type in src/types/vault.ts.
// Only what is listed here can ever reach the webview.
use serde::Serialize;

// camelCase so the JSON keys match TS: is_unlocked -> isUnlocked
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultStatus {
    pub exists: bool,
    pub is_unlocked: bool,
}
