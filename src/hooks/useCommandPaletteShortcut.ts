import { useEffect } from "react";
import { isMac } from "../utils/vaultHelpers";

// ⌘K on macOS, Ctrl+K elsewhere, wherever the focus is
function useCommandPaletteShortcut(onOpen: () => void) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const isModifierDown = isMac ? event.metaKey : event.ctrlKey;
      if (!isModifierDown || event.key.toLowerCase() !== "k") return;
      // Otherwise the webview could run its own Ctrl+K as well
      event.preventDefault();
      onOpen();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onOpen]);
}

export default useCommandPaletteShortcut;
