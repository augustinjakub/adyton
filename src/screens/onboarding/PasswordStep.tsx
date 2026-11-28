import { useState, type SubmitEvent } from "react";
import { CheckIcon, EyeIcon, EyeSlashIcon } from "@phosphor-icons/react";
import { startVaultSetup } from "../../services/vaultService";
import StrengthMeter from "../../components/StrengthMeter";

const MIN_LENGTH = 12;

type PasswordStepProps = {
  onBack: () => void;
  onWordsReady: (words: string[]) => void;
};

function PasswordStep({ onBack, onWordsReady }: PasswordStepProps) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [isRevealed, setIsRevealed] = useState(false);

  const isLongEnough = password.length >= MIN_LENGTH;
  const canContinue = isLongEnough && password === confirm;

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!canContinue) return;

    const words = await startVaultSetup(password);
    onWordsReady(words);
  }

  const inputType = isRevealed ? "text" : "password";

  return (
    <div className="w-full max-w-90 animate-fade-in motion-reduce:animate-none">
      <p className="mb-1 text-micro text-ink-muted">Step 1 of 3</p>
      <h1 className="text-title font-semibold">Create a master password</h1>
      <p className="mt-1 text-label text-ink-secondary">
        You will use it to unlock Adyton. Pick something you will remember
      </p>

      <form onSubmit={handleSubmit} className="mt-3.5 flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-label text-ink-muted">Master password</span>
          <input
            type={inputType}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
            autoComplete="new-password"
            spellCheck={false}
            className="field py-2 font-mono"
          />
          <div className="flex items-center justify-between text-micro text-ink-muted">
            <span className="flex items-center gap-1">
              {isLongEnough && <CheckIcon size={12} />}
              At least {MIN_LENGTH} characters
            </span>
            <StrengthMeter password={password} />
          </div>
        </label>

        <div className="flex flex-col gap-1.5">
          <label className="flex flex-col gap-1.5">
            <span className="text-label text-ink-muted">Confirm password</span>
            <input
              type={inputType}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              spellCheck={false}
              className="field py-2 font-mono"
            />
          </label>

          {/* This row is always there, so the layout doesn't jump when the message appears */}
          <div className="flex items-center justify-between text-micro">
            <button
              type="button"
              onClick={() => setIsRevealed(!isRevealed)}
              className="flex items-center gap-1 text-ink-secondary hover:text-ink-primary"
            >
              {isRevealed ? <EyeSlashIcon size={12} /> : <EyeIcon size={12} />}
              {isRevealed ? "Hide passwords" : "Show passwords"}
            </button>
            {confirm !== "" && password !== confirm && (
              <span className="text-signal-warning">Passwords don't match</span>
            )}
          </div>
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
            disabled={!canContinue}
            className="btn btn-primary"
          >
            Continue
          </button>
        </div>
      </form>
    </div>
  );
}

export default PasswordStep;
