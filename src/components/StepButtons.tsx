type StepButtonsProps = {
  submitLabel: string;
  canSubmit: boolean;
  onBack: () => void;
  className?: string; // the space above differs per screen
};

function StepButtons({
  submitLabel,
  canSubmit,
  onBack,
  className = "",
}: StepButtonsProps) {
  return (
    <div className={`flex justify-between ${className}`}>
      <button
        type="button"
        onClick={onBack}
        className="btn px-0 text-ink-secondary hover:text-ink-primary"
      >
        Back
      </button>
      {/* submit, so a click and Enter both send the form */}
      <button type="submit" disabled={!canSubmit} className="btn btn-primary">
        {submitLabel}
      </button>
    </div>
  );
}

export default StepButtons;
