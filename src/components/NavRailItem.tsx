import type { ReactNode } from "react";

type NavRailItemProps = {
  icon: ReactNode;
  label: string;
  variant?: "nav" | "add" | "utility";
  isSelected?: boolean;
  hasAlert?: boolean;
  onClick: () => void;
};

function NavRailItem({
  icon,
  label,
  variant = "nav",
  isSelected = false,
  hasAlert = false,
  onClick,
}: NavRailItemProps) {
  let style = "size-8 text-ink-secondary hover:text-ink-primary";
  // "+" is a key you press, so it's raised glass. Tabs have no background:
  // the selected one is lit and gets a lamp at the rail's edge
  if (variant === "add") {
    style =
      "size-7 bg-surface-subtle text-ink-primary shadow-glass hover:bg-surface-selected";
  } else if (variant === "utility") {
    style = "size-8 text-ink-muted hover:text-ink-primary";
  } else if (isSelected) {
    style = "size-8 text-ink-primary";
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-current={isSelected ? "page" : undefined}
      className={`relative flex items-center justify-center transition-colors rounded-sharp shrink-0 ${style}`}
    >
      <span aria-hidden="true">{icon}</span>
      {isSelected && (
        <span
          aria-hidden="true"
          className="lamp absolute top-1/2 -left-2.5 size-1 -translate-y-1/2 text-ink-primary"
        />
      )}
      {hasAlert && (
        <span
          aria-hidden="true"
          className="lamp absolute top-1.5 right-1.5 size-1.5 text-signal-warning-fill"
        />
      )}
    </button>
  );
}

export default NavRailItem;
