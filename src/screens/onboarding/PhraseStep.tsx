type PhraseStepProps = {
  words: string[];
  onContinue: () => void;
};

function PhraseStep({ words, onContinue }: PhraseStepProps) {
  return (
    <div className="w-full max-w-100 animate-fade-in motion-reduce:animate-none">
      <p className="mb-1 text-micro text-ink-muted">Step 2 of 3</p>
      <h1 className="text-title font-semibold">Save your recovery phrase</h1>
      <p className="mt-1 text-label text-ink-secondary">
        If you forget your master password, these 24 words are the only way back
        into your vault. Write them down in order and keep them somewhere safe.
        Paper is a good choice: nothing online can read it.
      </p>

      <ol className="mt-6 grid grid-cols-3 gap-x-4 gap-y-2">
        {words.map((word, index) => (
          <li key={index} className="flex items-center gap-2">
            <span className="w-4 shrink-0 text-right text-micro tabular-nums text-ink-muted">
              {index + 1}
            </span>
            <span className="field block py-1 font-mono text-label">
              {word}
            </span>
          </li>
        ))}
      </ol>

      <button
        type="button"
        onClick={onContinue}
        className="btn btn-primary mt-8 w-full"
      >
        Continue
      </button>
    </div>
  );
}

export default PhraseStep;
