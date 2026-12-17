import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type {
  AppSettings,
  SyncKeep,
  SyncResult,
  SyncSettings,
  VaultItemDetail,
  VaultItemInput,
  VaultItemSummary,
  VaultStatus,
} from "../types/vault";

// Every function here calls Rust: the vault, its items, password change,
// recovery, the clipboard, the generator, the settings and the idle lock.

// Rust: commands::items::get_vault_summaries decrypts every record and computes
// isWeak / isReused there. No password or notes ever reach the list.
export async function getVaultSummaries(): Promise<VaultItemSummary[]> {
  return invoke<VaultItemSummary[]>("get_vault_summaries");
}

// Rust: commands::items::get_vault_item_detail. null = no item with this id.
// The Rust struct has no password field, so the detail can't carry one.
export async function getVaultItemDetail(
  id: string,
): Promise<VaultItemDetail | null> {
  return invoke<VaultItemDetail | null>("get_vault_item_detail", { id });
}

// Rust: commands::items::reveal_item_password. The only way a stored password
// reaches the frontend: the user pressed the eye (later also Edit).
export async function revealItemPassword(id: string): Promise<string> {
  return invoke<string>("reveal_item_password", { id });
}

// Rust: commands::items::create_vault_item (UUID, fresh nonce, id as AAD).
// Returns the new item's id, the only thing the form needs to show it.
export async function createVaultItem(input: VaultItemInput): Promise<string> {
  return invoke<string>("create_vault_item", { input });
}

// Rust: commands::items::update_vault_item. Replaces the whole record (the form
// always sends every field), re-encrypted with a fresh nonce.
export async function updateVaultItem(
  id: string,
  input: VaultItemInput,
): Promise<void> {
  await invoke("update_vault_item", { id, input });
}

// Rust: commands::items::toggle_favorite. A star is a preference, not a change
// to the login, so updatedAt stays.
export async function toggleFavorite(id: string): Promise<void> {
  await invoke("toggle_favorite", { id });
}

// Rust: commands::items::move_to_trash / restore_from_trash set / clear deletedAt
export async function moveToTrash(id: string): Promise<void> {
  await invoke("move_to_trash", { id });
}

export async function restoreFromTrash(id: string): Promise<void> {
  await invoke("restore_from_trash", { id });
}

// Rust: commands::items::delete_permanently deletes the row
export async function deletePermanently(id: string): Promise<void> {
  await invoke("delete_permanently", { id });
}

// Rust: commands::vault::get_vault_status. The answer is a VaultStatus from types.rs
export async function getVaultStatus(): Promise<VaultStatus> {
  return invoke<VaultStatus>("get_vault_status");
}

// Rust: commands::vault::start_vault_setup (checks, Argon2id, real BIP-39 words).
// Nothing is saved until finish: the pending keys live in Rust. The words are
// only shown, never kept here.
export async function startVaultSetup(
  masterPassword: string,
): Promise<string[]> {
  return invoke<string[]>("start_vault_setup", { masterPassword });
}

// Rust: commands::vault::finish_vault_setup checks the 3 words and writes the vault file
export async function finishVaultSetup(
  checks: { position: number; word: string }[],
): Promise<boolean> {
  return invoke<boolean>("finish_vault_setup", { checks });
}

// Rust: commands::vault::unlock_vault (Argon2id, then try to open the Master Slot)
export async function unlockVault(masterPassword: string): Promise<boolean> {
  return invoke<boolean>("unlock_vault", { masterPassword });
}

// "Add this device": download the vault from a sync server and unlock it.
// Rust: commands::sync_join::join_sync. false = wrong master password, like unlock.
export async function joinSync(
  serverUrl: string,
  syncCode: string,
  masterPassword: string,
): Promise<boolean> {
  return invoke<boolean>("join_sync", { serverUrl, syncCode, masterPassword });
}

// Changing the password takes two calls, like recovery: the current password
// is sent once, so the frontend can drop it before the user types the new one.
// Rust: commands::password_change::start_password_change (Argon2id, then try
// the Master Slot). Only after true may finish run.
export async function startPasswordChange(
  currentPassword: string,
): Promise<boolean> {
  return invoke<boolean>("start_password_change", { currentPassword });
}

// Rust: commands::password_change::finish_password_change. New salt + Argon2id,
// the Vault Key re-wrapped in the Master Slot; no record is re-encrypted and
// the Recovery Slot stays. Throws without a proven start (a broken flow).
export async function finishPasswordChange(newPassword: string): Promise<void> {
  await invoke("finish_password_change", { newPassword });
}

// Rust: commands::password_change::cancel_password_change drops the proof
export async function cancelPasswordChange(): Promise<void> {
  await invoke("cancel_password_change");
}

// Recovery also takes two calls, so the 24 words are sent only once.
// The frontend can drop them before the user picks a new password.
// Rust: commands::recovery::start_recovery (checksum → HKDF → Recovery Slot).
// false = wrong words; the Vault Key waits in Rust until finish.
export async function startRecovery(words: string[]): Promise<boolean> {
  return invoke<boolean>("start_recovery", { words });
}

// Rust: commands::recovery::finish_recovery. New salt + Argon2id → the pending
// Vault Key re-wrapped in the Master Slot, then unlocked. The Recovery Slot
// stays. Throws without a pending recovery (a broken flow).
export async function finishRecovery(newMasterPassword: string): Promise<void> {
  await invoke("finish_recovery", { newMasterPassword });
}

// Rust: commands::recovery::cancel_recovery drops (and wipes) the pending key
export async function cancelRecovery(): Promise<void> {
  await invoke("cancel_recovery");
}

// Rust: commands::vault::lock_vault drops (and wipes) the Vault Key and
// clears the clipboard.
export async function lockVault(): Promise<void> {
  await invoke("lock_vault");
}

// Rust: commands::idle_lock::report_activity. "The user is still here": Rust
// keeps the only idle clock and starts it again.
export async function reportActivity(): Promise<void> {
  await invoke("report_activity");
}

// Rust's idle watch locks by itself (the key is already wiped), then sends
// "vault-locked". Resolves to the function that stops listening.
export async function onVaultLocked(
  handler: () => void,
): Promise<() => void> {
  return listen("vault-locked", handler);
}

// Rust: commands::clipboard::copy_item_secret reads the item and writes the OS
// clipboard itself, so the value never reaches JS. Only "password" or "username";
// returns the seconds until Rust clears it (only if it still holds that value).
export async function copyItemSecret(
  id: string,
  field: "password" | "username",
): Promise<number> {
  return invoke<number>("copy_item_secret", { id, field });
}

// Rust: commands::clipboard::clear_clipboard. Works while locked: the recovery
// screen clears the pasted words.
export async function clearClipboard(): Promise<void> {
  await invoke("clear_clipboard");
}

// Rust: commands::generator::generate_password. EFF words from the OS RNG with
// rejection sampling; Rust checks the 3–8 range, not only the slider.
export async function generatePassword(wordCount: number): Promise<string> {
  return invoke<string>("generate_password", { wordCount });
}

// Rust: commands::settings::get_settings. Stored encrypted inside the vault,
// so it works only while unlocked; no row yet = the defaults (5 min, 30 s).
export async function getSettings(): Promise<AppSettings> {
  return invoke<AppSettings>("get_settings");
}

// Rust: commands::settings::update_settings checks the values against the
// offered ones (a script could send 0 seconds), saves, and returns what it saved.
export async function updateSettings(
  settings: AppSettings,
): Promise<AppSettings> {
  return invoke<AppSettings>("update_settings", { settings });
}

// Rust: commands::sync::connect_sync. Uploads this vault as version 1 and
// returns the new sync code. The upload runs without Rust's lock.
export async function connectSync(serverUrl: string): Promise<string> {
  return invoke<string>("connect_sync", { serverUrl });
}

// Rust: commands::sync::get_sync_settings, read from the encrypted state file
export async function getSyncSettings(): Promise<SyncSettings | null> {
  return invoke<SyncSettings | null>("get_sync_settings");
}

// Rust: commands::sync::disconnect_sync. Forgets the server on this device only.
export async function disconnectSync(): Promise<void> {
  await invoke("disconnect_sync");
}

// Rust: commands::sync::sync_now. Changed here → upload; otherwise download a
// newer copy (an older one is refused: rollback protection).
export async function syncNow(): Promise<SyncResult> {
  return invoke<SyncResult>("sync_now");
}

// Rust: commands::sync::resolve_sync_conflict, after syncNow said "conflict"
export async function resolveSyncConflict(keep: SyncKeep): Promise<SyncResult> {
  return invoke<SyncResult>("resolve_sync_conflict", { keep });
}
