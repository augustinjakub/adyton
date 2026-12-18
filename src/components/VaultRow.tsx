import type { VaultItemSummary } from "../types/vault";
import VaultIcon from "./VaultIcon";

type VaultRowProps = {
  item: VaultItemSummary;
  isSelected: boolean;
  hasWarning: boolean;
  onSelect: () => void;
};

function VaultRow({ item, isSelected, hasWarning, onSelect }: VaultRowProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      data-row-id={item.id}
      aria-current={isSelected ? "true" : undefined}
      className={`flex w-full items-center gap-3 rounded-sharp px-1 my-2 py-1.5 text-left ${
        isSelected ? "bg-surface-control shadow-glass" : "hover:bg-surface-selected"
      }`}
    >
      <VaultIcon title={item.title} website={item.website} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{item.title}</div>
        <div
          className={`truncate text-label ${item.username ? "text-ink-secondary" : "text-ink-muted"}`}
        >
          {item.username || "No username"}
        </div>
      </div>
      {hasWarning && (
        <span
          title="Weak or reused password"
          className="size-1.5 shrink-0 rounded-full bg-signal-danger-fill"
        ></span>
      )}
    </button>
  );
}

export default VaultRow;
