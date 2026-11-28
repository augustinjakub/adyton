import { useState, type SubmitEvent } from "react";
import { randomInt } from "../../utils/randomInt";
import { finishVaultSetup } from "../../services/vaultService";

function pickPositions(): number[] {
  const positions: number[] = [];
  while (positions.length < 3) {
    const position = randomInt(24);
    if (!positions.includes(position)) positions.push(position);
  }
  return positions.sort((a, b) => a - b);
}

type VerifyStepProps = {
  onVerified: () => void;
  onBack: () => void;
};

function VerifyStep({ onVerified, onBack }: VerifyStepProps) {
  const [positions] = useState(() => pickPositions());
  const [answers, setAnswers] = useState(["", "", ""]);
  const [error, setError] = useState("");

  const allFilled = answers.every((answer) => answer.trim() !== "");

  function handleChange(index: number, value: string) {
    const newAnswers = [...answers];
    newAnswers[index] = value;
    setAnswers(newAnswers);
    setError("");
  }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();

    const checks = positions.map((position, i) => ({
      position,
      word: answers[i],
    }));
    const isCreated = await finishVaultSetup(checks);

    if (isCreated) onVerified();
    else setError("Some words don't match. Check your paper and try again.");
  }

  return (
    <div className="w-full max-w-80 animate-fade-in motion-reduce:animate-none">
      <p className="mb-1 text-micro text-ink-muted">Step 3 of 3</p>
      <h1 className="text-title font-semibold">Check your recovery phrase</h1>
      <p className="mt-1 text-label text-ink-secondary">
        Type these words from your paper.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
        {positions.map((position, index) => (
          <label key={position} className="flex flex-col gap-1.5">
            <span className="text-label text-ink-muted">
              Word {position + 1}
            </span>
            <input
              value={answers[index]}
              onChange={(e) => handleChange(index, e.target.value)}
              autoFocus={index === 0}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              className="field py-2 font-mono"
            />
          </label>
        ))}

        {error && <p className="text-label text-signal-warning">{error}</p>}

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
            disabled={!allFilled}
            className="btn btn-primary"
          >
            Finish
          </button>
        </div>
      </form>
    </div>
  );
}

export default VerifyStep;
