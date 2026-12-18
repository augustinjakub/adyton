import { useEffect } from "react";

// Esc closes the open dialog wherever focus is. A listener on the dialog itself
// misses the key after a click on its plain text, which moves focus to <body>
function useEscapeKey(onEscape: () => void) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onEscape();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onEscape]);
}

export default useEscapeKey;
