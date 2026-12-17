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
  let style =
    "size-8 text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary";
  // "add" and the selected tab are raised glass; everything else is flat
  if (variant === "add") {
    style =
      "size-7 bg-surface-subtle text-ink-primary shadow-glass hover:bg-surface-selected";
  } else if (variant === "utility") {
    style =
      "size-8 text-ink-muted hover:bg-surface-subtle hover:text-ink-primary";
  } else if (isSelected) {
    style = "size-8 bg-surface-selected text-ink-primary shadow-glass";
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
      {hasAlert && (
        <span
          aria-hidden="true"
          className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-signal-warning-fill"
        />
      )}
    </button>
  );
}

export default NavRailItem;
