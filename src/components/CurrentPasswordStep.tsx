import { useState, type SubmitEvent } from "react";
import { startPasswordChange } from "../services/vaultService";

type CurrentPasswordStepProps = {
  onBack: () => void;
  onVerified: () => void;
};

function CurrentPasswordStep({ onBack, onVerified }: CurrentPasswordStepProps) {
  // Sent to the backend once, then dropped when this step unmounts
  const [password, setPassword] = useState("");
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (password === "" || isChecking) return;

    setIsChecking(true);
    try {
      const isCorrect = await startPasswordChange(password);
      if (isCorrect) {
        onVerified();
      } else {
        setPassword("");
        setError("Wrong master password");
      }
    } catch {
      setError("Couldn't check the password. Try again.");
    } finally {
      setIsChecking(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3.5 flex flex-col gap-1.5">
      <label className="flex flex-col gap-1.5">
        <span className="text-label text-ink-muted">
          Current master password
        </span>
        <input
          type="password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setError(null);
          }}
          autoFocus
          autoComplete="current-password"
          spellCheck={false}
          className={`field py-2 font-mono ${error === null ? "" : "border-signal-danger caret-signal-danger"}`}
        />
      </label>
      {/* Always there, so nothing moves when the error appears */}
      <p role="alert" className="h-3.5 text-micro text-signal-danger">
        {error}
      </p>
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
          disabled={password === "" || isChecking}
          className="btn btn-primary"
        >
          Continue
        </button>
      </div>
    </form>
  );
}

export default CurrentPasswordStep;
