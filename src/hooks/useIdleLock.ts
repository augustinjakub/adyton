import { useEffect } from "react";
import { lockVault } from "../services/vaultService";

// What counts as "the user is still here"
const ACTIVITY_EVENTS = ["mousemove", "mousedown", "keydown", "wheel"];

// Locks the vault after `minutes` without mouse or keyboard activity. 0 = never
function useIdleLock(minutes: number, onLocked: () => void) {
  useEffect(() => {
    if (minutes === 0) return;

    const delay = minutes * 60 * 1000;

    // Same as the rail's Lock button: the backend forgets the key, then the lock screen
    async function lockNow() {
      await lockVault();
      onLocked();
    }

    // Any activity starts the countdown again
    function restartTimer() {
      window.clearTimeout(timer);
      timer = window.setTimeout(lockNow, delay);
    }

    let timer = window.setTimeout(lockNow, delay);
    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, restartTimer);
    }

    // Runs on lock (Workspace unmounts) and before a new `minutes` takes over
    return () => {
      window.clearTimeout(timer);
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, restartTimer);
      }
    };
  }, [minutes, onLocked]);
}

export default useIdleLock;
