type ChoiceOption = {
  label: string;
  value: string;
};

type SettingChoiceProps = {
  title: string;
  description: string;
  options: ChoiceOption[];
  value: string;
  onChange: (value: string) => void;
};

// One setting: its name, one line about it, and a track whose active option
// is a raised pill (design.md recipe)
function SettingChoice({
  title,
  description,
  options,
  value,
  onChange,
}: SettingChoiceProps) {
  return (
    <>
      <h3 className="font-medium">{title}</h3>
      <p className="mt-0.5 mb-2.5 text-label text-ink-secondary">
        {description}
      </p>
      <div
        role="group"
        aria-label={title}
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
    </>
  );
}

export default SettingChoice;
