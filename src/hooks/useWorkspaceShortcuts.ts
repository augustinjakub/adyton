import { useEffect } from "react";
import type { ActiveView } from "../types/navigation";
import { isMac } from "../utils/vaultHelpers";

type WorkspaceShortcuts = {
  onOpenPalette: () => void;
  onNewItem: () => void;
  onOpenSettings: () => void;
  onLock: () => void;
  onEscape: () => void;
  onEdit: () => void;
  onMove: (step: number) => void;
  onSelectView: (view: ActiveView) => void;
};

// ⌘ on macOS, Ctrl elsewhere; Esc on its own
function useWorkspaceShortcuts(shortcuts: WorkspaceShortcuts) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const isModifierDown = isMac ? event.metaKey : event.ctrlKey;
      const key = event.key.toLowerCase();

      // Locking wins over everything, even an open dialog (fail closed)
      if (isModifierDown && key === "l") {
        event.preventDefault();
        shortcuts.onLock();
        return;
      }

      // An open dialog owns the keyboard and handles its own Esc
      const openDialog = document.querySelector(
        '[role="dialog"], [role="alertdialog"]',
      );
      if (openDialog) return;

      if (event.key === "Escape") {
        shortcuts.onEscape();
        return;
      }
      // In a text field the arrows move the caret
      const target = event.target as HTMLElement;
      const isTyping =
        target.tagName === "INPUT" || target.tagName === "TEXTAREA";
      const isArrow = event.key === "ArrowDown" || event.key === "ArrowUp";
      if (isArrow && !isTyping) {
        event.preventDefault(); // the list would also scroll by itself
        shortcuts.onMove(event.key === "ArrowDown" ? 1 : -1);
        return;
      }
      if (!isModifierDown) return;

      // preventDefault: the webview must not run its own shortcut too (Ctrl+N = new window)
      if (key === "k") {
        event.preventDefault();
        shortcuts.onOpenPalette();
      } else if (key === "n") {
        event.preventDefault();
        shortcuts.onNewItem();
      } else if (key === ",") {
        event.preventDefault();
        shortcuts.onOpenSettings();
      } else if (key === "e") {
        event.preventDefault();
        shortcuts.onEdit();
      } else if (key === "1") {
        event.preventDefault();
        shortcuts.onSelectView("all");
      } else if (key === "2") {
        event.preventDefault();
        shortcuts.onSelectView("favorites");
      } else if (key === "3") {
        event.preventDefault();
        shortcuts.onSelectView("audit");
      } else if (key === "4") {
        event.preventDefault();
        shortcuts.onSelectView("trash");
      }
    }

    // true = capture phase: runs before React's handlers, while every dialog is still on screen
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [shortcuts]);
}

export default useWorkspaceShortcuts;
