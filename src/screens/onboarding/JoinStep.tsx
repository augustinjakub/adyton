import { useState, type SubmitEvent } from "react";
import { joinSync } from "../../services/vaultService";

type JoinStepProps = {
  onBack: () => void;
  onJoined: () => void;
};

function JoinStep({ onBack, onJoined }: JoinStepProps) {
  // The password and code live only here and go straight to vaultService
  const [serverUrl, setServerUrl] = useState("");
  const [syncCode, setSyncCode] = useState("");
  const [password, setPassword] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit =
    serverUrl !== "" && syncCode !== "" && password !== "" && !isJoining;

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!canSubmit) return;

    setError(null);
    setIsJoining(true);
    try {
      const isJoined = await joinSync(serverUrl, syncCode, password);
      if (isJoined) {
        onJoined();
      } else {
        setPassword("");
        setError("Wrong master password");
      }
    } catch (rustError) {
      // Rust's messages are written for the user (address rule, unknown code, offline)
      setError(String(rustError));
    } finally {
      setIsJoining(false);
    }
  }

  return (
    <div className="w-full max-w-90 animate-fade-in motion-reduce:animate-none">
      <h1 className="text-title font-semibold">Add this device</h1>
      <p className="mt-1 text-label text-ink-secondary">
        Find the server address and sync code in Settings on your other device.
      </p>

      <form onSubmit={handleSubmit} className="mt-3.5 flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-label text-ink-muted">Server address</span>
          <input
            value={serverUrl}
            onChange={(e) => setServerUrl(e.target.value)}
            autoFocus
            spellCheck={false}
            placeholder="https://sync.example.com"
            className="field py-2"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-label text-ink-muted">Sync code</span>
          <input
            value={syncCode}
            onChange={(e) => setSyncCode(e.target.value)}
            placeholder="32 characters"
            spellCheck={false}
            autoComplete="off"
            className="field py-2 font-mono"
          />
        </label>

        <div className="flex flex-col gap-1.5">
          <label className="flex flex-col gap-1.5">
            <span className="text-label text-ink-muted">Master password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              spellCheck={false}
              className="field py-2 font-mono"
            />
          </label>
          {/* Always there, so the layout doesn't jump when a message appears */}
          <p role="alert" className="min-h-4 text-micro text-signal-danger">
            {error}
          </p>
        </div>

        <div className="mt-2 flex justify-between">
          <button
            type="button"
            onClick={onBack}
            className="btn px-0 text-ink-secondary hover:text-ink-primary"
          >
            Back
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="btn btn-primary"
          >
            {isJoining ? "Joining…" : "Join"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default JoinStep;
