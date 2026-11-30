import { useState } from "react";
import UnlockStep from "./lock/UnlockStep";
import RecoveryWordsStep from "./lock/RecoveryWordsStep";
import { cancelRecovery } from "../services/vaultService";
import NewPasswordStep from "./lock/NewPasswordStep";
import WindowControls from "../components/WindowControls";

type LockScreenProps = {
  onUnlocked: () => void;
};

type Step = "unlock" | "words" | "new-password";

function LockScreen({ onUnlocked }: LockScreenProps) {
  const [step, setStep] = useState<Step>("unlock");

  function handleCancelRecovery() {
    cancelRecovery();
    setStep("unlock");
  }

  let content;

  if (step === "unlock") {
    content = (
      <UnlockStep
        onUnlocked={onUnlocked}
        onForgotPassword={() => setStep("words")}
      />
    );
  } else if (step === "words") {
    content = (
      <RecoveryWordsStep
        onBack={() => setStep("unlock")}
        onVerified={() => setStep("new-password")}
      />
    );
  } else {
    content = (
      <NewPasswordStep onBack={handleCancelRecovery} onUnlocked={onUnlocked} />
    );
  }

  return (
    <div
      data-tauri-drag-region
      className="relative flex h-full items-center justify-center bg-surface-base px-8 pb-[10vh]"
    >
      <WindowControls />
      {content}
    </div>
  );
}

export default LockScreen;
