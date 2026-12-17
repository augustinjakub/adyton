type SegmentedOption = {
  label: string;
  value: string;
};

type SegmentedControlProps = {
  label: string; // read by screen readers, the group has no visible label
  options: SegmentedOption[];
  value: string;
  onChange: (value: string) => void;
};

// One track, the active option is a raised pill (design.md recipe)
function SegmentedControl({
  label,
  options,
  value,
  onChange,
}: SegmentedControlProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex rounded-sharp bg-surface-subtle p-0.5"
    >
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={isActive}
            className={`flex-1 cursor-pointer rounded-sharp py-1 text-label font-medium transition-colors ${isActive ? "bg-surface-raised text-ink-primary shadow-glass" : "text-ink-secondary hover:text-ink-primary"}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export default SegmentedControl;
