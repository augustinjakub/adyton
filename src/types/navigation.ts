export type ActiveView = "all" | "favorites" | "audit" | "trash";
export type ActiveModal = "command-palette" | "settings" | null;

export type ThemePreference = "system" | "light" | "dark";

export type VaultSortBy = "title" | "updated";

export type AppPhase = "loading" | "no-vault" | "locked" | "unlocked";

// What the inspector shows. One state instead of an id plus flags, so
// "editing one item while creating another" can't happen
export type VaultSelection =
  | { mode: "none" }
  | { mode: "view"; id: string }
  | { mode: "edit"; id: string; withNewPassword: boolean }
  | { mode: "new" };
