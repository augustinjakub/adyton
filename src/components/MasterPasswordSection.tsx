import { useEffect, useState } from "react";
import {
  cancelPasswordChange,
  finishPasswordChange,
} from "../services/vaultService";
import CurrentPasswordStep from "./CurrentPasswordStep";
import NewPasswordForm from "./NewPasswordForm";

type Step = "idle" | "current" | "new";

// Changes the master password in two steps, like recovery: the current
// password is checked first and isn't kept while the new one is typed
function MasterPasswordSection() {
  const [step, setStep] = useState<Step>("idle");
  const [isChanged, setIsChanged] = useState(false);

  // Closing Settings or locking half-way must not leave a change pending
  useEffect(() => {
    return () => {
      cancelPasswordChange();
    };
  }, []);

  async function handleNewPassword(newPassword: string) {
    const isDone = await finishPasswordChange(newPassword);
    // NewPasswordForm catches this and shows its error line
    if (!isDone) throw new Error("No password change pending");
    setIsChanged(true);
    setStep("idle");
  }

  // Back from the new password drops the permission the first step got
  function handleBackToCurrent() {
    cancelPasswordChange();
    setStep("current");
  }

  if (step === "idle") {
    return (
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="font-medium">Master password</h3>
          <p
            aria-live="polite"
            className="mt-0.5 text-label text-ink-secondary"
          >
            {isChanged
              ? "Changed. Your recovery phrase stays the same."
              : "Changing it keeps your recovery phrase the same."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setStep("current")}
          className="btn btn-secondary shrink-0"
        >
          Change
        </button>
      </div>
    );
  }

  return (
    <>
      <h3 className="font-medium">Change master password</h3>
      {step === "current" ? (
        <CurrentPasswordStep
          onBack={() => setStep("idle")}
          onVerified={() => setStep("new")}
        />
      ) : (
        <NewPasswordForm
          label="New master password"
          submitLabel="Change password"
          onBack={handleBackToCurrent}
          onSubmit={handleNewPassword}
        />
      )}
    </>
  );
}

export default MasterPasswordSection;
