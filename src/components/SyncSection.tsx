import { useState } from "react";
import { disconnectSync } from "../services/vaultService";
import type { SyncSettings } from "../types/vault";
import SyncConnectForm from "./SyncConnectForm";

type SyncSectionProps = {
  // null = not connected. Loaded by useSync before Settings opens.
  syncSettings: SyncSettings | null | "failed";
  onChange: (syncSettings: SyncSettings | null) => void;
};

function SyncSection({ syncSettings, onChange }: SyncSectionProps) {
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDisconnect() {
    try {
      await disconnectSync();
      setIsConfirming(false);
      onChange(null);
    } catch {
      setError("Couldn't disconnect. Try again.");
    }
  }

  // Cancel closes the whole question, a failed attempt's error too
  function handleCancel() {
    setIsConfirming(false);
    setError(null);
  }

  if (syncSettings === "failed") {
    return (
      <p role="alert" className="text-label text-signal-danger">
        Couldn't read the sync settings
      </p>
    );
  }
  if (syncSettings === null) {
    return <SyncConnectForm onConnected={onChange} />;
  }

  // One line under the title: an error, the question, or the server
  let description = syncSettings.serverUrl;
  if (error !== null) {
    description = error;
  } else if (isConfirming) {
    description = "Disconnect this device? The server keeps its copy.";
  }

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-medium">Sync</h3>
          <p
            aria-live="polite"
            className={`mt-0.5 truncate text-label ${error === null ? "text-ink-secondary" : "text-signal-danger"}`}
          >
            {description}
          </p>
        </div>
        {isConfirming ? (
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              autoFocus
              onClick={handleCancel}
              className="btn btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDisconnect}
              className="btn btn-danger"
            >
              Disconnect
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setIsConfirming(true)}
            className="btn btn-secondary shrink-0"
          >
            Disconnect
          </button>
        )}
      </div>

      <p className="mt-2 text-label text-ink-muted">
        Sync code for your other devices
      </p>
      {/* One click selects the whole code for ⌘C: the webview has no clipboard access */}
      <p className="mt-1 font-mono text-label break-all select-all">
        {syncSettings.syncCode}
      </p>
    </>
  );
}

export default SyncSection;
