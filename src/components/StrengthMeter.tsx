import { evaluatePasswordStrength } from "../utils/passwordStrength";

function StrengthMeter({ password }: { password: string }) {
  if (password === "") return null;

  const { score, label, isWeak } = evaluatePasswordStrength(password);
  const color = isWeak ? "bg-signal-warning" : "bg-accent";

  return (
    <div className="flex items-center gap-2">
      <div className="flex gap-1">
        {[1, 2, 3, 4].map((bar) => (
          <div
            key={bar}
            className={`h-1 w-5 rounded-micro ${bar <= score ? color : "bg-surface-subtle"}`}
          />
        ))}
      </div>
      <span className="text-micro text-ink-secondary">{label}</span>
    </div>
  );
}

export default StrengthMeter;
