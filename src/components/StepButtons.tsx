type StepButtonsProps = {
  submitLabel: string;
  canSubmit: boolean;
  onBack: () => void;
  className?: string; // the space above, which differs per screen
};

// Back on the left, the form's submit on the right: the end of every
// onboarding, recovery and password step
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
      {/* type="submit": a click and Enter in a field both send the form */}
      <button type="submit" disabled={!canSubmit} className="btn btn-primary">
        {submitLabel}
      </button>
    </div>
  );
}

export default StepButtons;
