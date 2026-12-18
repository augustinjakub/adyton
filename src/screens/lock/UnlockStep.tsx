import { useState, type SubmitEvent } from "react";
import {
  ArrowRightIcon,
  CircleNotchIcon,
  EyeIcon,
  EyeSlashIcon,
} from "@phosphor-icons/react";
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
      <AdytonMark size={40} className="mb-2" />
      <h1 className="text-title font-semibold">Adyton</h1>

      <p
        role="alert"
        className={
          error === null
            ? "mt-1 text-label text-ink-secondary"
            : "mt-1 text-label text-signal-danger"
        }
      >
        {error === null ? "Your vault is locked" : error}
      </p>

      <form onSubmit={handleSubmit} className="relative mt-3 w-full">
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
              ? "field py-2 pr-17 font-mono placeholder:font-sans"
              : "field py-2 pr-17 font-mono placeholder:font-sans border-signal-danger caret-signal-danger"
          }
        />

        <button
          type="button"
          onClick={() => setIsRevealed(!isRevealed)}
          aria-label={isRevealed ? "Hide password" : "Show password"}
          className="icon-btn absolute top-1/2 right-8.5 size-7 -translate-y-1/2"
        >
          {isRevealed ? <EyeSlashIcon size={15} /> : <EyeIcon size={15} />}
        </button>

        {/* Like the macOS login: the arrow submits, Enter does the same */}
        <button
          type="submit"
          disabled={password === "" || isUnlocking}
          aria-label={isUnlocking ? "Unlocking" : "Unlock"}
          className="icon-btn absolute top-1/2 right-1.5 size-7 -translate-y-1/2 disabled:pointer-events-none disabled:text-ink-muted"
        >
          {isUnlocking ? (
            <CircleNotchIcon
              size={15}
              className="animate-spin motion-reduce:animate-none"
            />
          ) : (
            <ArrowRightIcon size={15} />
          )}
        </button>
      </form>
      <button
        type="button"
        onClick={onForgotPassword}
        className="btn mt-2 text-label text-ink-muted hover:text-ink-primary"
      >
        Use recovery phrase
      </button>
    </div>
  );
}

export default UnlockStep;
