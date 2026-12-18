import { useState, type SubmitEvent } from "react";
import { connectSync } from "../services/vaultService";
import type { SyncSettings } from "../types/vault";

type SyncConnectFormProps = {
  onConnected: (settings: SyncSettings) => void;
};

function SyncConnectForm({ onConnected }: SyncConnectFormProps) {
  const [serverUrl, setServerUrl] = useState("");
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = serverUrl !== "" && !isConnecting;

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!canSubmit) return;

    setError(null);
    setIsConnecting(true);
    try {
      const syncCode = await connectSync(serverUrl);
      onConnected({ serverUrl: serverUrl.trim(), syncCode });
    } catch (rustError) {
      // Rust's messages are written for the user (address rule, unreachable)
      setError(String(rustError));
    } finally {
      setIsConnecting(false);
    }
  }

  return (
    <>
      <h3 className="font-medium">Sync</h3>
      <p className="mt-0.5 mb-2.5 text-label text-ink-secondary">
        Keep this vault the same on your other devices.
      </p>
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          value={serverUrl}
          onChange={(e) => {
            setServerUrl(e.target.value);
            setError(null);
          }}
          spellCheck={false}
          placeholder="https://sync.example.com"
          aria-label="Server address"
          className="field min-w-0 flex-1 py-1.5"
        />
        <button
          type="submit"
          disabled={!canSubmit}
          className="btn btn-secondary shrink-0"
        >
          {isConnecting ? "Connecting…" : "Connect"}
        </button>
      </form>
      {error !== null && (
        <p role="alert" className="mt-1.5 text-micro text-signal-danger">
          {error}
        </p>
      )}
    </>
  );
}

export default SyncConnectForm;
