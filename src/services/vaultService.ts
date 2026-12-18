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

// The only file that talks to Rust. Each function calls the command with the same name

// Rust computes isWeak and isReused, no password or notes reach the list
export async function getVaultSummaries(): Promise<VaultItemSummary[]> {
  return invoke<VaultItemSummary[]>("get_vault_summaries");
}

// null = no such item. The Rust struct has no password field
export async function getVaultItemDetail(
  id: string,
): Promise<VaultItemDetail | null> {
  return invoke<VaultItemDetail | null>("get_vault_item_detail", { id });
}

// The only way a stored password reaches the frontend, after the eye or Edit
export async function revealItemPassword(id: string): Promise<string> {
  return invoke<string>("reveal_item_password", { id });
}

// Returns the new item's id
export async function createVaultItem(input: VaultItemInput): Promise<string> {
  return invoke<string>("create_vault_item", { input });
}

// Replaces the whole record
export async function updateVaultItem(
  id: string,
  input: VaultItemInput,
): Promise<void> {
  await invoke("update_vault_item", { id, input });
}

export async function toggleFavorite(id: string): Promise<void> {
  await invoke("toggle_favorite", { id });
}

export async function moveToTrash(id: string): Promise<void> {
  await invoke("move_to_trash", { id });
}

export async function restoreFromTrash(id: string): Promise<void> {
  await invoke("restore_from_trash", { id });
}

export async function deletePermanently(id: string): Promise<void> {
  await invoke("delete_permanently", { id });
}

export async function getVaultStatus(): Promise<VaultStatus> {
  return invoke<VaultStatus>("get_vault_status");
}

// Nothing is saved until finish, the keys wait in Rust
export async function startVaultSetup(
  masterPassword: string,
): Promise<string[]> {
  return invoke<string[]>("start_vault_setup", { masterPassword });
}

// Rust checks the 3 words and writes the vault file
export async function finishVaultSetup(
  checks: { position: number; word: string }[],
): Promise<boolean> {
  return invoke<boolean>("finish_vault_setup", { checks });
}

export async function unlockVault(masterPassword: string): Promise<boolean> {
  return invoke<boolean>("unlock_vault", { masterPassword });
}

// "Add this device". false = wrong master password
export async function joinSync(
  serverUrl: string,
  syncCode: string,
  masterPassword: string,
): Promise<boolean> {
  return invoke<boolean>("join_sync", { serverUrl, syncCode, masterPassword });
}

// Two calls, so the current password can be dropped before the new one is typed
export async function startPasswordChange(
  currentPassword: string,
): Promise<boolean> {
  return invoke<boolean>("start_password_change", { currentPassword });
}

// Only the Master Slot changes, the items and the recovery words stay
export async function finishPasswordChange(newPassword: string): Promise<void> {
  await invoke("finish_password_change", { newPassword });
}

export async function cancelPasswordChange(): Promise<void> {
  await invoke("cancel_password_change");
}

// Two calls, so the words can be dropped before the new password is typed.
// false = wrong words
export async function startRecovery(words: string[]): Promise<boolean> {
  return invoke<boolean>("start_recovery", { words });
}

// Saves the new password and unlocks. The recovery words stay valid
export async function finishRecovery(newMasterPassword: string): Promise<void> {
  await invoke("finish_recovery", { newMasterPassword });
}

export async function cancelRecovery(): Promise<void> {
  await invoke("cancel_recovery");
}

// Rust wipes the Vault Key and clears the clipboard
export async function lockVault(): Promise<void> {
  await invoke("lock_vault");
}

// The user is still here, Rust restarts its idle clock
export async function reportActivity(): Promise<void> {
  await invoke("report_activity");
}

// Rust locks by itself and then sends "vault-locked". Resolves to the stop function
export async function onVaultLocked(
  handler: () => void,
): Promise<() => void> {
  return listen("vault-locked", handler);
}

// Rust copies the value itself, so it never reaches JS. Returns the seconds until it's cleared
export async function copyItemSecret(
  id: string,
  field: "password" | "username",
): Promise<number> {
  return invoke<number>("copy_item_secret", { id, field });
}

// Works while locked, the recovery screen clears the pasted words
export async function clearClipboard(): Promise<void> {
  await invoke("clear_clipboard");
}

export async function generatePassword(wordCount: number): Promise<string> {
  return invoke<string>("generate_password", { wordCount });
}

// Stored encrypted in the vault, so only while unlocked
export async function getSettings(): Promise<AppSettings> {
  return invoke<AppSettings>("get_settings");
}

// Rust checks the values and returns what it saved
export async function updateSettings(
  settings: AppSettings,
): Promise<AppSettings> {
  return invoke<AppSettings>("update_settings", { settings });
}

// Uploads this vault as version 1 and returns the sync code
export async function connectSync(serverUrl: string): Promise<string> {
  return invoke<string>("connect_sync", { serverUrl });
}

export async function getSyncSettings(): Promise<SyncSettings | null> {
  return invoke<SyncSettings | null>("get_sync_settings");
}

// Only this device forgets the server
export async function disconnectSync(): Promise<void> {
  await invoke("disconnect_sync");
}

// Uploads or downloads. An older server copy is refused (rollback protection)
export async function syncNow(): Promise<SyncResult> {
  return invoke<SyncResult>("sync_now");
}

export async function resolveSyncConflict(keep: SyncKeep): Promise<SyncResult> {
  return invoke<SyncResult>("resolve_sync_conflict", { keep });
}
