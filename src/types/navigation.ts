export type ActiveView = "all" | "favorites" | "audit" | "trash";

export type VaultSortBy = "title" | "updated";

export type AppPhase = "loading" | "no-vault" | "locked" | "unlocked";

// One state instead of an id plus flags, so editing and creating can't happen at once
export type VaultSelection =
  | { mode: "none" }
  | { mode: "view"; id: string }
  | { mode: "edit"; id: string; withNewPassword: boolean }
  | { mode: "new" };
