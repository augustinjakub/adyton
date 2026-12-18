import { useEffect } from "react";
import { onVaultLocked, reportActivity } from "../services/vaultService";

const ACTIVITY_EVENTS = ["mousemove", "mousedown", "keydown", "wheel"];

// Rust needs a sign of life now and then, not every mouse move
const REPORT_EVERY_MS = 5_000;

// Rust does the locking, this hook only reports activity and shows the lock screen
function useIdleLock(onLocked: () => void) {
  useEffect(() => {
    let lastReport = 0;

    function handleActivity() {
      const now = Date.now();
      if (now - lastReport < REPORT_EVERY_MS) return;
      lastReport = now;
      reportActivity();
    }

    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, handleActivity);
    }

    // listen() gives the stop function only later, so keep the promise
    const stopListeningPromise = onVaultLocked(onLocked);

    return () => {
      // Stops even if listening only starts after this cleanup
      stopListeningPromise.then((stopListening) => stopListening());
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, handleActivity);
      }
    };
  }, [onLocked]);
}

export default useIdleLock;
