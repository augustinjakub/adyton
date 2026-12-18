import { useState, type SubmitEvent } from "react";
import { randomInt } from "../../utils/randomInt";
import { finishVaultSetup } from "../../services/vaultService";
import { isBip39Word } from "../../utils/bip39";

function pickPositions(): number[] {
  const positions: number[] = [];
  while (positions.length < 3) {
    const position = randomInt(24);
    if (!positions.includes(position)) positions.push(position);
  }
  return positions.sort((a, b) => a - b);
}

type VerifyStepProps = {
  words: string[];
  onVerified: () => void;
  onBack: () => void;
};

function VerifyStep({ words, onVerified, onBack }: VerifyStepProps) {
  const [positions] = useState(() => pickPositions());
  const [answers, setAnswers] = useState(["", "", ""]);
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allValid = answers.every((answer) => isBip39Word(answer));

  function handleChange(index: number, value: string) {
    const newAnswers = [...answers];
    newAnswers[index] = value;
    setAnswers(newAnswers);
    setError(null);
  }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!allValid || isChecking) return;

    const checks = positions.map((position, i) => ({
      position,
      word: answers[i],
    }));

    setIsChecking(true);
    try {
      const isCreated = await finishVaultSetup(checks);
      if (isCreated) {
        onVerified();
      } else {
        setError("Some words don't match. Check your recovery phrase.");
      }
    } catch {
      // Rust writes the vault file here, and that can fail
      setError("Couldn't create the vault. Try again.");
    } finally {
      setIsChecking(false);
    }
  }

  return (
    <div className="w-full max-w-100 animate-fade-in motion-reduce:animate-none">
      <p className="mb-1 text-micro text-ink-muted">Step 3 of 3</p>
      <h1 className="text-title font-semibold">Check your recovery phrase</h1>
      <p
        role="alert"
        className={
          error === null
            ? "mt-1 text-label text-ink-secondary"
            : "mt-1 text-label text-signal-danger"
        }
      >
        {error === null ? "Fill in the 3 missing words" : error}
      </p>

      <form onSubmit={handleSubmit} className="mt-6">
        <ol className="grid grid-cols-3 gap-x-4 gap-y-2">
          {words.map((word, index) => {
            // -1 = a word the user already sees; 0, 1, 2 = one of the 3 to type
            const answerIndex = positions.indexOf(index);

            return (
              <li key={index} className="flex items-center gap-2">
                <span className="w-4 shrink-0 text-right text-micro tabular-nums text-ink-muted">
                  {index + 1}
                </span>
                {answerIndex === -1 ? (
                  <input
                    value={word}
                    disabled
                    className="field py-1 font-mono text-label disabled:text-ink-muted"
                  />
                ) : (
                  <input
                    value={answers[answerIndex]}
                    onChange={(e) => handleChange(answerIndex, e.target.value)}
                    autoFocus={answerIndex === 0}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    aria-label={`Word ${index + 1}`}
                    className={`field py-1 font-mono text-label ${
                      answers[answerIndex] !== "" &&
                      !isBip39Word(answers[answerIndex])
                        ? "not-focus:border-signal-danger"
                        : ""
                    }`}
                  />
                )}
              </li>
            );
          })}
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
            {isChecking ? "Creating…" : "Finish"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default VerifyStep;
