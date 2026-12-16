import { useEffect } from "react";
import { onVaultLocked, reportActivity } from "../services/vaultService";

// What counts as "the user is still here"
const ACTIVITY_EVENTS = ["mousemove", "mousedown", "keydown", "wheel"];

// Rust's clock needs a sign of life now and then, not every mouse move
const REPORT_EVERY_MS = 5_000;

// Rust keeps the idle clock and locks by itself (idle_lock.rs). This hook only
// reports activity and shows the lock screen when Rust says it has locked.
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

    // listen() hands back its stop function only later, so the cleanup can
    // run first (StrictMode, or a quick lock): then stop as soon as it arrives
    let ignore = false;
    let stopListening: (() => void) | null = null;
    async function startListening() {
      const stop = await onVaultLocked(onLocked);
      if (ignore) {
        stop();
        return;
      }
      stopListening = stop;
    }
    startListening();

    // Runs on lock (Workspace unmounts)
    return () => {
      ignore = true;
      if (stopListening !== null) stopListening();
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, handleActivity);
      }
    };
  }, [onLocked]);
}

export default useIdleLock;
