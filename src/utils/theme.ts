// The look only, not a secret: kept in localStorage (outside the encrypted
// vault), because the lock screen must have the right colours before unlock
export type Theme = "system" | "light" | "dark";

const STORAGE_KEY = "adyton-theme";

export function getSavedTheme(): Theme {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === "light" || saved === "dark") return saved;
  return "system";
}

// index.css switches color-scheme on data-theme; no attribute = follow macOS
export function applyTheme(theme: Theme) {
  if (theme === "system") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    document.documentElement.setAttribute("data-theme", theme);
  }
}

export function saveTheme(theme: Theme) {
  localStorage.setItem(STORAGE_KEY, theme);
  applyTheme(theme);
}
