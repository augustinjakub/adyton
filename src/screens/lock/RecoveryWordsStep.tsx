import { useState, type ClipboardEvent, type SubmitEvent } from "react";
import { clearClipboard, startRecovery } from "../../services/vaultService";
import { isBip39Word, normalizeRecoverySecret } from "../../utils/bip39";

type RecoveryWordsStepProps = {
  onBack: () => void;
  onVerified: () => void;
};

function RecoveryWordsStep({ onBack, onVerified }: RecoveryWordsStepProps) {
  // The words are as secret as the master password: they live only here,
  // go to vaultService once, and are dropped when this step unmounts.

  const [words, setWords] = useState<string[]>(() => Array(24).fill(""));
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allValid = words.every((word) => isBip39Word(word));

  function handleWordChange(index: number, value: string) {
    const newWords = [...words];
    newWords[index] = value;
    setWords(newWords);
    setError(null);
  }

  function handlePaste(index: number, event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData("text");
    const pastedWords = normalizeRecoverySecret(pasted).split("-");

    //* if there is pasted only one word let tauri handle it normally
    if (pastedWords.length < 2) return;

    event.preventDefault();

    const newWords = [...words];
    for (let i = 0; i < pastedWords.length; i++) {
      const target = index + i;
      if (target >= 24) break;
      newWords[target] = pastedWords[i];
    }
    setWords(newWords);
    setError(null);
    clearClipboard();
  }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!allValid || isChecking) return;

    setIsChecking(true);
    try {
      const isCorrect = await startRecovery(words);
      if (isCorrect) {
        onVerified();
      } else {
        setError("These words don't match this vault");
      }
    } catch {
      setError("Couldn't check the words");
    } finally {
      setIsChecking(false);
    }
  }
  return (
    <div className="w-full max-w-100 animate-fade-in motion-reduce:animate-none">
      <h1 className="text-title font-semibold">Enter your recovery phrase</h1>
      <p
        role="alert"
        className={
          error === null
            ? "mt-1 text-label text-ink-secondary"
            : "mt-1 text-label text-signal-warning"
        }
      >
        {error === null
          ? "Type the 24 words in the order you wrote them down"
          : error}
      </p>

      <form onSubmit={handleSubmit} className="mt-6">
        <ol className="grid grid-cols-3 gap-x-4 gap-y-2">
          {words.map((word, index) => (
            <li key={index} className="flex items-center gap-2">
              <span className="w-4 text-right text-micro text-ink-muted">
                {index + 1}
              </span>
              <input
                value={word}
                onChange={(e) => handleWordChange(index, e.target.value)}
                onPaste={(e) => handlePaste(index, e)}
                autoFocus={index === 0}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                aria-label={`Word ${index + 1}`}
                className={`field py-1 font-mono text-label ${word !== "" && !isBip39Word(word) ? "not-focus:border-signal-warning" : ""}`}
              />
            </li>
          ))}
        </ol>

        <div className="mt-8 flex justify-between">
          <button
            type="button"
            onClick={onBack}
            className="btn px-0 text-ink-secondary hover:text-ink-primary"
          >
            Back
          </button>
          <button
            type="submit"
            disabled={!allValid || isChecking}
            className="btn btn-primary"
          >
            {isChecking ? "Checking" : "Continue"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default RecoveryWordsStep;
