// Everything that crosses IPC (matches types.rs). Only VaultItemInput holds a secret, the one just typed

export type VaultStatus = {
  exists: boolean;
  isUnlocked: boolean;
};

export type AppSettings = {
  autoLockMinutes: number; // 0 = never
  clipboardClearSeconds: number;
};

export type VaultItemSummary = {
  id: string;
  title: string;
  username: string;
  website: string;
  isFavorite: boolean;
  isReused: boolean;
  isWeak: boolean;
  updatedAt: number;
  deletedAt: number | null;
};

export type ReusedSibling = {
  id: string;
  title: string;
};

export type StrengthSummary = {
  score: 1 | 2 | 3 | 4;
  label: "Weak" | "Fair" | "Good" | "Strong";
};

export type VaultItemDetail = VaultItemSummary & {
  notes: string;
  createdAt: number;
  strength: StrengthSummary | null; // null = the item has no password
  reusedWith: ReusedSibling[];
};

export type VaultItemInput = {
  title: string;
  username: string;
  password: string;
  website: string;
  notes: string;
  isFavorite: boolean;
};

// The code is shown so other devices can join
export type SyncSettings = {
  serverUrl: string;
  syncCode: string;
};

// "conflict" = both sides changed, the user picks a copy
export type SyncResult = "uploaded" | "downloaded" | "upToDate" | "conflict";
export type SyncKeep = "thisDevice" | "server";
