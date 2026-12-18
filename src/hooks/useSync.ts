import { useEffect, useState } from "react";
import {
  getSyncSettings,
  resolveSyncConflict,
  syncNow,
} from "../services/vaultService";
import type { SyncKeep, SyncResult, SyncSettings } from "../types/vault";

// "unchanged" = up to date: nothing happened, so it gets no colour
export type SyncMessage = {
  text: string;
  tone: "changed" | "unchanged" | "error";
};

// null = not connected
export type LoadedSyncSettings = SyncSettings | null | "loading" | "failed";

const MESSAGE_MS = 2_500;

function resultText(result: SyncResult) {
  if (result === "uploaded") return "Uploaded this device's changes";
  if (result === "downloaded") return "Downloaded the newest vault";
  return "Up to date";
}

// The rail's Sync button and Settings both need to know if this vault is
// connected, so it's loaded once here, before Settings can open
function useSync(onNotConnected: () => void, onDownloaded: () => void) {
  const [syncSettings, setSyncSettings] =
    useState<LoadedSyncSettings>("loading");
  const [isSyncing, setIsSyncing] = useState(false);
  // Outlasts isSyncing until the icon has finished its turn (see finishTurn)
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

  // The result hides itself after a few seconds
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

  // Called by the icon after every full turn: a fast sync still shows one
  // whole turn, and the icon never stops halfway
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
