import { useState, type SubmitEvent } from "react";
import { EyeIcon, EyeSlashIcon } from "@phosphor-icons/react";
import { unlockVault } from "../../services/vaultService";
import AdytonMark from "../../components/AdytonMark";

type UnlockStepProps = {
  onUnlocked: () => void;
  onForgotPassword: () => void;
};

function UnlockStep({ onUnlocked, onForgotPassword }: UnlockStepProps) {
  // The password lives only here and goes straight to vaultService.
  // App never sees it, and it's dropped when this screen unmounts.
  const [password, setPassword] = useState("");
  const [isRevealed, setIsRevealed] = useState(false);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (password === "" || isUnlocking) return;

    setError(null);
    setIsUnlocking(true);

    try {
      const isValid = await unlockVault(password);
      if (isValid) {
        onUnlocked();
      } else {
        setPassword("");
        setError("Wrong master password");
      }
    } catch {
      setError("Couldn't unlock the vault");
    } finally {
      setIsUnlocking(false);
    }
  }

  return (
    <div className="flex w-full max-w-80 flex-col  items-center animate-fade-in motion-reduce:animate-none">
      <AdytonMark size={40} className="mb-2 text-accent" />
      <h1 className="text-title font-semibold">Adyton</h1>

      <p
        role="alert"
        className={
          error === null
            ? "mt-1 text-label text-ink-secondary"
            : "mt-1 text-label text-signal-warning"
        }
      >
        {error === null ? "Enter your password to unlock" : error}
      </p>

      <form
        onSubmit={handleSubmit}
        className="mt-3 flex w-full flex-col gap-2.5"
      >
        <div className="relative">
          <input
            type={isRevealed ? "text" : "password"}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
            autoFocus
            autoComplete="current-password"
            spellCheck={false}
            placeholder="Master password"
            aria-label="Master password"
            className={
              error === null
                ? "field py-2 pr-9 font-mono placeholder:font-sans"
                : "field py-2 pr-9 font-mono placeholder:font-sans border-signal-warning caret-signal-warning"
            }
          />

          <button
            type="button"
            onClick={() => setIsRevealed(!isRevealed)}
            aria-label={isRevealed ? "Hide password" : "Show password"}
            className="icon-btn absolute top-1/2 right-1.5 size-7 -translate-y-1/2"
          >
            {isRevealed ? <EyeSlashIcon size={15} /> : <EyeIcon size={15} />}
          </button>
        </div>

        <button
          type="submit"
          disabled={password === "" || isUnlocking}
          className="btn btn-primary w-full py-2 "
        >
          {isUnlocking ? "Unlocking..." : "Unlock"}
        </button>
      </form>
      <button
        type="button"
        onClick={onForgotPassword}
        className="btn mt-1 text-label text-ink-muted hover:text-ink-primary"
      >
        Forgot password?
      </button>
    </div>
  );
}

export default UnlockStep;
