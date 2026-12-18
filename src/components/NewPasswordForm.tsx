import { useState, type SubmitEvent } from "react";
import { CheckIcon, EyeIcon, EyeSlashIcon } from "@phosphor-icons/react";
import StrengthMeter from "./StrengthMeter";
import { evaluatePasswordStrength } from "../utils/passwordStrength";

const MIN_LENGTH = 12;

type NewPasswordFormProps = {
  label?: string;
  submitLabel: string;
  onBack: () => void;
  // The parent decides what happens with the password (create vault, recover…)
  onSubmit: (password: string) => Promise<void>;
};

function NewPasswordForm({
  label = "Master password",
  submitLabel,
  onBack,
  onSubmit,
}: NewPasswordFormProps) {
  // The new password stays inside this form until it's handed to the parent once
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [isRevealed, setIsRevealed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Characters, like Rust: .length counts an emoji as 2 (UTF-16 units)
  const isLongEnough = Array.from(password).length >= MIN_LENGTH;
  const canSubmit = isLongEnough && password === confirm && !isSubmitting;

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!canSubmit) return;

    setIsSubmitting(true);
    try {
      await onSubmit(password);
    } catch {
      // One place for errors, whichever screen uses this form
      setError("Couldn't save the password. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  // The row under the confirm field shows one message at a time
  let message = null;
  if (error !== null) {
    message = error;
  } else if (confirm !== "" && password !== confirm) {
    message = "Passwords don't match";
  }

  const inputType = isRevealed ? "text" : "password";

  return (
    <form onSubmit={handleSubmit} className="mt-3.5 flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-label text-ink-muted">{label}</span>
        <input
          type={inputType}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setError(null);
          }}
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
          {password !== "" && (
            <StrengthMeter strength={evaluatePasswordStrength(password)} />
          )}
        </div>
      </label>

      <div className="flex flex-col gap-1.5">
        <label className="flex flex-col gap-1.5">
          <span className="text-label text-ink-muted">Confirm password</span>
          <input
            type={inputType}
            value={confirm}
            onChange={(e) => {
              setConfirm(e.target.value);
              setError(null);
            }}
            autoComplete="new-password"
            spellCheck={false}
            className="field py-2 font-mono"
          />
        </label>

        {/* This row is always there, so the layout doesn't jump when a message appears */}
        <div className="flex items-center justify-between text-micro">
          <button
            type="button"
            onClick={() => setIsRevealed(!isRevealed)}
            className="flex items-center gap-1 text-ink-secondary hover:text-ink-primary"
          >
            {isRevealed ? <EyeSlashIcon size={12} /> : <EyeIcon size={12} />}
            {isRevealed ? "Hide passwords" : "Show passwords"}
          </button>
          {message !== null && (
            <span role="alert" className="text-signal-danger">
              {message}
            </span>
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
        <button type="submit" disabled={!canSubmit} className="btn btn-primary">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

export default NewPasswordForm;
