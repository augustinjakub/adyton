import { useEffect, useState } from "react";
import {
  getSyncSettings,
  resolveSyncConflict,
  syncNow,
} from "../services/vaultService";
import type { SyncKeep, SyncResult, SyncSettings } from "../types/vault";

// "unchanged" gets no color, nothing happened
export type SyncMessage = {
  text: string;
  tone: "changed" | "unchanged" | "error";
};

// null = not connected
type LoadedSyncSettings = SyncSettings | null | "loading" | "failed";

const MESSAGE_MS = 2_500;

function resultText(result: SyncResult) {
  if (result === "uploaded") return "Uploaded this device's changes";
  if (result === "downloaded") return "Downloaded the newest vault";
  return "Up to date";
}

// Loaded once here, because the Sync button and Settings both need it
function useSync(onNotConnected: () => void, onDownloaded: () => void) {
  const [syncSettings, setSyncSettings] =
    useState<LoadedSyncSettings>("loading");
  const [isSyncing, setIsSyncing] = useState(false);
  // Stays on until the icon finishes its turn
  const [isSpinning, setIsSpinning] = useState(false);
  const [isConflict, setIsConflict] = useState(false);
  const [message, setMessage] = useState<SyncMessage | null>(null);

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const loaded = await getSyncSettings();
        if (!ignore) setSyncSettings(loaded);
      } catch {
        if (!ignore) setSyncSettings("failed");
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    if (message === null) return;
    const timer = setTimeout(() => setMessage(null), MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [message]);

  function showResult(result: SyncResult) {
    if (result === "conflict") {
      setIsConflict(true);
      return;
    }
    if (result === "downloaded") onDownloaded();
    const tone = result === "upToDate" ? "unchanged" : "changed";
    setMessage({ text: resultText(result), tone });
  }

  async function run(action: () => Promise<SyncResult>) {
    setMessage(null);
    setIsSyncing(true);
    setIsSpinning(true);
    try {
      showResult(await action());
    } catch (rustError) {
      setMessage({ text: String(rustError), tone: "error" });
    } finally {
      setIsSyncing(false);
    }
  }

  function startSync() {
    if (isSyncing) return;
    if (syncSettings === null) {
      onNotConnected();
      return;
    }
    run(syncNow);
  }

  function resolveConflict(keep: SyncKeep) {
    setIsConflict(false);
    run(() => resolveSyncConflict(keep));
  }

  // After every full turn, so the icon never stops halfway
  function finishTurn() {
    if (!isSyncing) setIsSpinning(false);
  }

  return {
    syncSettings,
    setSyncSettings,
    isSyncing,
    isSpinning,
    finishTurn,
    isConflict,
    message,
    startSync,
    resolveConflict,
    cancelConflict: () => setIsConflict(false),
  };
}

export default useSync;
