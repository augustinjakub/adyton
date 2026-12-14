import { invoke } from "@tauri-apps/api/core";
import type { VaultRecord } from "../tmp-data/mockVault";
import type {
  AppSettings,
  VaultItemDetail,
  VaultItemInput,
  VaultItemSummary,
  VaultStatus,
} from "../types/vault";
import {
  evaluatePasswordStrength,
  generatePassphrase,
} from "../utils/passwordStrength";

// The vault itself lives in Rust now (start screen, setup, unlock, lock).
// Bridge until B3/B4: the mock still holds the items (empty after every start),
// plus the password and words for mock password change and recovery.
let mockDb: VaultRecord[] = [];
let clipboardClearTimer: number | undefined;
let isUnlocked = false;
let mockMasterPassword = "";
let mockSettings: AppSettings = {
  autoLockMinutes: 5,
  clipboardClearSeconds: 30,
};
let mockRecoveryWords: string[] = [];

function assertUnlocked(): void {
  if (!isUnlocked) throw new Error("Vault is locked");
}

// Other items (not in Trash) with the same password. Computed on every read,
// never stored, so no change to the vault can forget to update it
function findReusedWith(item: VaultRecord): VaultRecord[] {
  if (item.deletedAt !== null || item.password === "") return [];
  return mockDb.filter(
    (other) =>
      other.id !== item.id &&
      other.deletedAt === null &&
      other.password === item.password,
  );
}

// An empty password isn't weak, it's missing
function isWeakPassword(password: string): boolean {
  return password !== "" && evaluatePasswordStrength(password).score <= 2;
}

function toSummary(item: VaultRecord): VaultItemSummary {
  return {
    id: item.id,
    title: item.title,
    username: item.username,
    website: item.website,
    isFavorite: item.isFavorite,
    isReused: findReusedWith(item).length > 0,
    isWeak: isWeakPassword(item.password),
    updatedAt: item.updatedAt,
    deletedAt: item.deletedAt,
  };
}

export async function getVaultSummaries(): Promise<VaultItemSummary[]> {
  assertUnlocked();
  return mockDb.map(toSummary);
}

export async function getVaultItemDetail(
  id: string,
): Promise<VaultItemDetail | null> {
  assertUnlocked();
  const item = mockDb.find((entry) => entry.id === id);
  if (!item) return null;

  const reusedWith = findReusedWith(item).map((other) => ({
    id: other.id,
    title: other.title,
  }));

  // null = the item has no password
  const strength =
    item.password === "" ? null : evaluatePasswordStrength(item.password);

  //* Allow-list: every field is named, so the password can't slip through
  // TODO: Rust - decrypt this one record, return everything except the password
  return {
    ...toSummary(item),
    notes: item.notes,
    createdAt: item.createdAt,
    strength,
    reusedWith,
  };
}

// The only way a plaintext password reaches the frontend: the user pressed
// the eye (later also Edit). Copying never needs it (copyItemSecret).
export async function revealItemPassword(id: string): Promise<string> {
  assertUnlocked();
  // TODO: Rust - decrypt only this record and return only its password
  const item = mockDb.find((entry) => entry.id === id);
  if (!item) throw new Error("Item not found");
  return item.password;
}

// Returns the new item's id, the only thing the form needs to show it
export async function createVaultItem(input: VaultItemInput): Promise<string> {
  assertUnlocked();
  const now = Date.now();
  const created: VaultRecord = {
    ...input,
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  mockDb = [created, ...mockDb];
  return created.id;
}

export async function updateVaultItem(
  id: string,
  input: VaultItemInput,
): Promise<void> {
  assertUnlocked();
  mockDb = mockDb.map((entry) =>
    entry.id === id ? { ...entry, ...input, updatedAt: Date.now() } : entry,
  );
}

// A star is a preference, not a change to the login, so updatedAt stays
export async function toggleFavorite(id: string): Promise<void> {
  assertUnlocked();
  mockDb = mockDb.map((entry) =>
    entry.id === id ? { ...entry, isFavorite: !entry.isFavorite } : entry,
  );
}

export async function moveToTrash(id: string): Promise<void> {
  assertUnlocked();
  mockDb = mockDb.map((entry) =>
    entry.id === id ? { ...entry, deletedAt: Date.now() } : entry,
  );
}

export async function restoreFromTrash(id: string): Promise<void> {
  assertUnlocked();
  mockDb = mockDb.map((entry) =>
    entry.id === id ? { ...entry, deletedAt: null } : entry,
  );
}

export async function deletePermanently(id: string): Promise<void> {
  assertUnlocked();
  mockDb = mockDb.filter((entry) => entry.id !== id);
}

// Rust: commands::get_vault_status. The answer is a VaultStatus from types.rs
export async function getVaultStatus(): Promise<VaultStatus> {
  return invoke<VaultStatus>("get_vault_status");
}

// Rust: commands::start_vault_setup (checks, Argon2id, real BIP-39 words).
// Nothing is saved until finish: the pending keys live in Rust.
// Bridge: the mock keeps the password and words for its password change and
// recovery (until B4).
export async function startVaultSetup(
  masterPassword: string,
): Promise<string[]> {
  const words = await invoke<string[]>("start_vault_setup", { masterPassword });
  mockMasterPassword = masterPassword;
  mockRecoveryWords = words;
  return words;
}

// Rust: commands::finish_vault_setup checks the 3 words and writes the vault file
export async function finishVaultSetup(
  checks: { position: number; word: string }[],
): Promise<boolean> {
  const isCreated = await invoke<boolean>("finish_vault_setup", { checks });
  if (isCreated) isUnlocked = true;
  return isCreated;
}

// Rust: commands::unlock_vault (Argon2id, then try to open the Master Slot)
export async function unlockVault(masterPassword: string): Promise<boolean> {
  const isValid = await invoke<boolean>("unlock_vault", { masterPassword });
  if (isValid) {
    isUnlocked = true;
    mockMasterPassword = masterPassword;
  }
  return isValid;
}

// Changing the password takes two calls, like recovery: the current password
// is sent once, so the frontend can drop it before the user types the new one
let isPasswordChangePending = false;

export async function startPasswordChange(
  currentPassword: string,
): Promise<boolean> {
  assertUnlocked();
  // TODO: Rust - Argon2id(current password) and try to open the Master Slot.
  // Only if that works may finish_password_change run
  isPasswordChangePending = currentPassword === mockMasterPassword;
  return isPasswordChangePending;
}

// Throws if start didn't succeed first: that's a broken flow, not a wrong answer
export async function finishPasswordChange(newPassword: string): Promise<void> {
  assertUnlocked();
  // TODO: Rust - new salt, Argon2id(new password) → re-wrap the Vault Key in
  // the Master Slot. No entry is re-encrypted, the Recovery Slot stays the same
  if (!isPasswordChangePending) throw new Error("No password change pending");
  if (newPassword.length < 12) {
    throw new Error("Master password must be at least 12 characters");
  }
  mockMasterPassword = newPassword;
  isPasswordChangePending = false;
}

export async function cancelPasswordChange(): Promise<void> {
  isPasswordChangePending = false;
}

// Recovery also takes two calls, so the 24 words are sent only once.
// The frontend can drop them before the user picks a new password.
let isRecoveryPending = false;

export async function startRecovery(words: string[]): Promise<boolean> {
  // TODO: Rust - HKDF-SHA256(BIP-39 entropy) → Recovery Key, unwrap the
  // Vault Key from the Recovery Slot, keep it pending in RAM only
  // No vault made in this session: the list is empty, so nothing matches
  if (words.length !== 24) return false;

  // Word by word, in order (Rust will check the BIP-39 checksum instead)
  isRecoveryPending = words.every(
    (word, index) => word.trim().toLowerCase() === mockRecoveryWords[index],
  );
  return isRecoveryPending;
}

// Throws if startRecovery didn't succeed first, like finishPasswordChange
export async function finishRecovery(newMasterPassword: string): Promise<void> {
  // TODO: Rust - Argon2id(new password) → re-wrap the pending Vault Key in
  // the Master Slot, then zeroize. The Recovery Slot stays the same
  if (!isRecoveryPending) throw new Error("No recovery in progress");
  if (newMasterPassword.length < 12) {
    throw new Error("Master password must be at least 12 characters");
  }
  mockMasterPassword = newMasterPassword;
  isRecoveryPending = false;
  isUnlocked = true;
}

export async function cancelRecovery(): Promise<void> {
  // TODO: Rust - zeroize the pending Vault Key
  isRecoveryPending = false;
}

// Rust: commands::lock_vault drops (and wipes) the Vault Key.
// The mock flags stay until B3 moves the items to Rust.
export async function lockVault(): Promise<void> {
  await invoke("lock_vault");
  isUnlocked = false;
  isRecoveryPending = false;
  isPasswordChangePending = false;
  await clearClipboard();
}

export async function copyItemSecret(
  id: string,
  field: "password" | "username",
): Promise<number> {
  assertUnlocked();
  // TODO: Replace with Rust command that decrypts straight to OS clipboard & zeroizes buffer
  const item = mockDb.find((entry) => entry.id === id);
  if (!item || !item[field]) throw new Error("Nothing to copy");
  await copyToClipboard(item[field]);
  return mockSettings.clipboardClearSeconds;
}

// Private: the frontend can copy only a stored field (copyItemSecret),
// never any text it chooses. Rust: a helper inside copy_item_secret
async function copyToClipboard(text: string): Promise<void> {
  // TODO: Rust - OS clipboard (Tauri clipboard plugin) + the clear timer
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // ignore possible errors for now
  }

  clearTimeout(clipboardClearTimer);
  clipboardClearTimer = window.setTimeout(
    clearClipboard,
    mockSettings.clipboardClearSeconds * 1000,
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

// A passphrase of `wordCount` words. The backend checks the range,
// not only the slider
export async function generatePassword(wordCount: number): Promise<string> {
  // TODO: Replace with Rust OsRng-based generator command (same 3–8 check)
  if (wordCount < 3 || wordCount > 8) {
    throw new Error("Word count must be between 3 and 8");
  }
  return generatePassphrase(wordCount);
}

// The only values the backend accepts. The dialog offers the same ones, but a
// script in the webview could send 0 seconds and switch the clipboard clear off
const AUTO_LOCK_CHOICES = [0, 1, 5, 15, 30];
const CLIPBOARD_CLEAR_CHOICES = [15, 30, 60, 90];

export async function getSettings(): Promise<AppSettings> {
  assertUnlocked();
  // TODO: Replace with Rust command reading settings from config / vault header
  return { ...mockSettings };
}

export async function updateSettings(
  settings: AppSettings,
): Promise<AppSettings> {
  assertUnlocked();
  // TODO: Rust - the same check, then save
  if (
    !AUTO_LOCK_CHOICES.includes(settings.autoLockMinutes) ||
    !CLIPBOARD_CLEAR_CHOICES.includes(settings.clipboardClearSeconds)
  ) {
    throw new Error("Unsupported setting");
  }
  // Allow-list: only these two fields are stored
  mockSettings = {
    autoLockMinutes: settings.autoLockMinutes,
    clipboardClearSeconds: settings.clipboardClearSeconds,
  };
  return { ...mockSettings };
}
