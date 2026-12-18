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

// ⌘ on macOS, Ctrl elsewhere
function useWorkspaceShortcuts(shortcuts: WorkspaceShortcuts) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const isModifierDown = isMac ? event.metaKey : event.ctrlKey;
      const key = event.key.toLowerCase();

      // Locking always wins, even over an open dialog
      if (isModifierDown && key === "l") {
        event.preventDefault();
        shortcuts.onLock();
        return;
      }

      // An open dialog handles its own keys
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
        event.preventDefault(); // or the list scrolls too
        shortcuts.onMove(event.key === "ArrowDown" ? 1 : -1);
        return;
      }
      if (!isModifierDown) return;

      // So the webview doesn't run its own shortcut too (Ctrl+N opens a window)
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

    // Capture phase, so it runs before React's handlers while dialogs are still open
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [shortcuts]);
}

export default useWorkspaceShortcuts;
