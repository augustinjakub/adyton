import { INITIAL_MOCK_VAULT } from "../tmp-data/mockVault";
import type {
  StrengthSummary,
  VaultItemDetail,
  VaultItemInput,
  VaultItemSummary,
  VaultRecord,
} from "../types/vault";
import {
  evaluatePasswordStrength,
  generatePassphrase,
  generateRandomPassword,
} from "../utils/passwordStrength";

import { normalizeRecoverySecret, generateRecoveryWords } from "../utils/bip39";

export type VaultStatus = {
  exists: boolean;
  isUnlocked: boolean;
};

export type GeneratorOptions =
  | { kind: "passphrase"; wordCount: number; includeExtras: boolean }
  | { kind: "random"; length: number; includeSpecial: boolean };

export type AppSettings = {
  autoLockMinutes: number; // 0 = never
  clipboardClearSeconds: number;
};

// DEV: flip to test LockScreen / onboarding flows
const DEV_START = "unlocked" as "unlocked" | "locked" | "no-vault";

let mockDb = updateFlags([...INITIAL_MOCK_VAULT]);
let clipboardClearTimer: number | undefined;
let isUnlocked = DEV_START === "unlocked";
let vaultExists = DEV_START !== "no-vault";
let mockMasterPassword: null | string = "Adyton";
let mockSettings: AppSettings = {
  autoLockMinutes: 5,
  clipboardClearSeconds: 30,
};
let mockRecoverySecret =
  "royal-negative-napkin-crystal-action-sport-broccoli-frown-swear-pistol-tooth-unaware-spawn-tennis-plug-rule-leg-agent-pumpkin-aim-surge-injury-pelican-random";

function assertUnlocked(): void {
  if (!isUnlocked) throw new Error("Vault is locked");
}

function generateRecoverySecret(): string {
  return generateRecoveryWords(24);
}

function updateFlags(items: VaultRecord[]): VaultRecord[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    if (item.deletedAt === null && item.password) {
      counts.set(item.password, (counts.get(item.password) ?? 0) + 1);
    }
  }

  return items.map((item) => ({
    ...item,
    isReused:
      item.deletedAt === null &&
      Boolean(item.password) &&
      (counts.get(item.password) ?? 0) > 1,
    isWeak:
      Boolean(item.password) && evaluatePasswordStrength(item.password).isWeak,
  }));
}

function toSummary(item: VaultRecord): VaultItemSummary {
  return {
    id: item.id,
    title: item.title,
    username: item.username,
    website: item.website,
    isFavorite: item.isFavorite,
    isReused: item.isReused,
    isWeak: item.isWeak,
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

  const reusedWith =
    item.deletedAt === null && item.password
      ? mockDb
          .filter(
            (other) =>
              other.id !== item.id &&
              other.deletedAt === null &&
              other.password === item.password,
          )
          .map((other) => ({ id: other.id, title: other.title }))
      : [];

  // Only score and label: the entropy bits would hint at the length
  let strength: StrengthSummary | null = null;
  if (item.password) {
    const result = evaluatePasswordStrength(item.password);
    strength = { score: result.score, label: result.label };
  }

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

export async function createVaultItem(
  input: VaultItemInput,
): Promise<VaultItemSummary> {
  assertUnlocked();
  const now = Date.now();
  const created: VaultRecord = {
    ...input,
    id: crypto.randomUUID(),
    isReused: false,
    isWeak: false,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  mockDb = updateFlags([created, ...mockDb]);
  return toSummary(mockDb.find((entry) => entry.id === created.id) ?? created);
}

export async function updateVaultItem(
  id: string,
  input: VaultItemInput,
): Promise<void> {
  assertUnlocked();
  mockDb = updateFlags(
    mockDb.map((entry) =>
      entry.id === id ? { ...entry, ...input, updatedAt: Date.now() } : entry,
    ),
  );
}

export async function toggleFavorite(id: string): Promise<void> {
  assertUnlocked();
  mockDb = mockDb.map((entry) =>
    entry.id === id
      ? { ...entry, isFavorite: !entry.isFavorite, updatedAt: Date.now() }
      : entry,
  );
}

export async function moveToTrash(id: string): Promise<void> {
  assertUnlocked();
  mockDb = updateFlags(
    mockDb.map((entry) =>
      entry.id === id ? { ...entry, deletedAt: Date.now() } : entry,
    ),
  );
}

export async function restoreFromTrash(id: string): Promise<void> {
  assertUnlocked();
  mockDb = updateFlags(
    mockDb.map((entry) =>
      entry.id === id ? { ...entry, deletedAt: null } : entry,
    ),
  );
}

export async function deletePermanently(id: string): Promise<void> {
  assertUnlocked();
  mockDb = updateFlags(mockDb.filter((entry) => entry.id !== id));
}

export async function getVaultStatus(): Promise<VaultStatus> {
  // TODO: Replace with Rust command checking vault file existence + in-memory Vault Key
  return { exists: vaultExists, isUnlocked };
}

// Creating a vault takes two calls, so nothing is saved until the user has
// proven they wrote the recovery phrase down. If the app crashes in between,
// the pending setup is lost with the RAM and no half-made vault is left behind.
let pendingSetup: { masterPassword: string; words: string[] } | null = null;

export async function startVaultSetup(
  masterPassword: string,
): Promise<string[]> {
  // TODO: Rust - Argon2id + BIP-39 entropy, kept in RAM only (zeroized on cancel)
  if (masterPassword.length < 12) {
    throw new Error("Master password must be at least 12 characters");
  }
  const words = generateRecoverySecret().split("-");
  pendingSetup = { masterPassword, words };
  return words;
}

export async function finishVaultSetup(
  checks: { position: number; word: string }[],
): Promise<boolean> {
  // TODO: Rust - compare the words, write the vault file, zeroize the pending setup
  if (pendingSetup === null) return false;

  // Exactly 3 different positions, so an empty list can't skip the check.
  const positions = new Set(checks.map((check) => check.position));
  if (checks.length !== 3 || positions.size !== 3) return false;

  const words = pendingSetup.words;
  const allCorrect = checks.every(
    (check) => check.word.trim().toLowerCase() === words[check.position],
  );
  if (!allCorrect) return false;

  // Only now does the vault exist.
  vaultExists = true;
  isUnlocked = true;
  mockMasterPassword = pendingSetup.masterPassword;
  mockRecoverySecret = words.join("-");
  mockDb = [];
  pendingSetup = null;
  return true;
}

export async function unlockVault(masterPassword: string): Promise<boolean> {
  // TODO: Replace with Rust Argon2id Master Slot decryption
  const valid =
    vaultExists &&
    masterPassword.trim().length > 0 &&
    (mockMasterPassword === null || masterPassword === mockMasterPassword);
  isUnlocked = valid;
  return valid;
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

export async function finishPasswordChange(
  newPassword: string,
): Promise<boolean> {
  assertUnlocked();
  // TODO: Rust - new salt, Argon2id(new password) → re-wrap the Vault Key in
  // the Master Slot. No entry is re-encrypted, the Recovery Slot stays the same
  if (!isPasswordChangePending) return false;
  if (newPassword.length < 12) {
    throw new Error("Master password must be at least 12 characters");
  }
  mockMasterPassword = newPassword;
  isPasswordChangePending = false;
  return true;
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
  if (!vaultExists || words.length !== 24) return false;

  const typed = normalizeRecoverySecret(words.join("-"));
  isRecoveryPending = typed === normalizeRecoverySecret(mockRecoverySecret);
  return isRecoveryPending;
}

export async function finishRecovery(
  newMasterPassword: string,
): Promise<boolean> {
  // TODO: Rust - Argon2id(new password) → re-wrap the pending Vault Key in
  // the Master Slot, then zeroize. The Recovery Slot stays the same
  if (!isRecoveryPending) return false;
  if (newMasterPassword.length < 12) {
    throw new Error("Master password must be at least 12 characters");
  }
  mockMasterPassword = newMasterPassword;
  isRecoveryPending = false;
  isUnlocked = true;
  return true;
}

export async function cancelRecovery(): Promise<void> {
  // TODO: Rust - zeroize the pending Vault Key
  isRecoveryPending = false;
}

export async function lockVault(): Promise<void> {
  // TODO: Replace with Rust Vault Key zeroization in RAM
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

export async function copyToClipboard(text: string): Promise<void> {
  // TODO: Replace with Rust/Tauri clipboard command + backend timer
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

export async function generatePassword(
  options: GeneratorOptions,
): Promise<string> {
  // TODO: Replace with Rust OsRng-based generator command
  return options.kind === "passphrase"
    ? generatePassphrase(options.wordCount, options.includeExtras)
    : generateRandomPassword(options.length, options.includeSpecial);
}

export async function getSettings(): Promise<AppSettings> {
  // TODO: Replace with Rust command reading settings from config / vault header
  return { ...mockSettings };
}

export async function updateSettings(
  patch: Partial<AppSettings>,
): Promise<AppSettings> {
  // TODO: Replace with Rust command persisting settings
  mockSettings = { ...mockSettings, ...patch };
  return { ...mockSettings };
}
