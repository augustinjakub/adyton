import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type {
  AppSettings,
  VaultItemDetail,
  VaultItemInput,
  VaultItemSummary,
  VaultStatus,
} from "../types/vault";

// The vault, its items, password change, recovery, the generator and the
// settings live in Rust. Bridge until B5 Step 4: the TS clipboard.
let clipboardClearTimer: number | undefined;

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

// Rust: commands::vault::lock_vault drops (and wipes) the Vault Key.
// The TS clipboard clear stays until B5 Step 4.
export async function lockVault(): Promise<void> {
  await invoke("lock_vault");
  await clearClipboard();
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

export async function copyItemSecret(
  id: string,
  field: "password" | "username",
): Promise<number> {
  // Bridge until B5: Rust gives the value and TS copies it. B5: Rust writes the
  // OS clipboard itself, so a copied password never reaches JS
  let text = "";
  if (field === "password") {
    text = await revealItemPassword(id);
  } else {
    const detail = await getVaultItemDetail(id);
    if (detail !== null) text = detail.username;
  }
  if (!text) throw new Error("Nothing to copy");
  const settings = await getSettings();
  await copyToClipboard(text, settings.clipboardClearSeconds);
  return settings.clipboardClearSeconds;
}

// Private: the frontend can copy only a stored field (copyItemSecret),
// never any text it chooses. Rust: a helper inside copy_item_secret
async function copyToClipboard(
  text: string,
  clearAfterSeconds: number,
): Promise<void> {
  // TODO: Rust - OS clipboard (Tauri clipboard plugin) + the clear timer
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // ignore possible errors for now
  }

  clearTimeout(clipboardClearTimer);
  clipboardClearTimer = window.setTimeout(
    clearClipboard,
    clearAfterSeconds * 1000,
  );
}

export async function clearClipboard(): Promise<void> {
  clearTimeout(clipboardClearTimer);
  clipboardClearTimer = undefined;
  try {
    await navigator.clipboard.writeText("");
  } catch {
    // WebViews may block clipboard writes outside a user gesture
  }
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
