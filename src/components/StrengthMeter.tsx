import type { StrengthSummary } from "../types/vault";

//* shows a strength result never computes it, doesn't use password just strngth
function StrengthMeter({ strength }: { strength: StrengthSummary }) {
  const isWeak = strength.score <= 2;
  const barColor = isWeak ? "bg-signal-warning-fill" : "bg-signal-success-fill";
  const textColor = isWeak ? "text-signal-warning" : "text-signal-success";

  return (
    <div className="flex items-center gap-2">
      <div className="flex gap-1">
        {[1, 2, 3, 4].map((bar) => (
          <div
            key={bar}
            className={`h-1 w-5 rounded-micro ${bar <= strength.score ? barColor : "bg-surface-subtle"}`}
          />
        ))}
      </div>
      <span className={`text-micro ${textColor}`}>{strength.label}</span>
    </div>
  );
}

export default StrengthMeter;
