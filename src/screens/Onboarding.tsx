import { useState } from "react";
import WelcomeStep from "./onboarding/WelcomeStep";
import PasswordStep from "./onboarding/PasswordStep";
import PhraseStep from "./onboarding/PhraseStep";
import VerifyStep from "./onboarding/VerifyStep";
import WindowControls from "../components/WindowControls";

type OnboardingProps = {
  onCreated: () => void;
};

type Step = "welcome" | "password" | "phrase" | "verify";

function Onboarding({ onCreated }: OnboardingProps) {
  const [step, setStep] = useState<Step>("welcome");
  const [words, setWords] = useState<string[]>([]);

  function handleWordsReady(newWords: string[]) {
    setWords(newWords);
    setStep("phrase");
  }

  let content;
  if (step === "welcome") {
    content = <WelcomeStep onCreateVault={() => setStep("password")} />;
  } else if (step === "password") {
    content = (
      <PasswordStep
        onBack={() => setStep("welcome")}
        onWordsReady={handleWordsReady}
      />
    );
  } else if (step === "phrase") {
    content = <PhraseStep words={words} onContinue={() => setStep("verify")} />;
  } else {
    content = (
      <VerifyStep
        words={words}
        onVerified={onCreated}
        onBack={() => setStep("phrase")}
      />
    );
  }

  return (
    <div
      data-tauri-drag-region
      className="relative flex h-full items-center justify-center px-8"
    >
      <WindowControls />
      {content}
    </div>
  );
}

export default Onboarding;
