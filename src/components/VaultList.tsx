import type { ActiveView, VaultSortBy } from "../types/navigation";
import type { VaultItemSummary } from "../types/vault";
import VaultRow from "./VaultRow";
import AdytonMark from "./AdytonMark";
import AuditSection from "./AuditSection";

type VaultListProps = {
  activeView: ActiveView;
  items: VaultItemSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  sortBy: VaultSortBy;
  onSortChange: (sortBy: VaultSortBy) => void;
};

const VIEW_TITLES = {
  all: "All items",
  favorites: "Favorites",
  audit: "Security audit",
  trash: "Trash",
};

const EMPTY_MESSAGES = {
  all: "Your vault is empty",
  favorites: "No favorites yet",
  audit: "No weak or reused passwords",
  trash: "Trash is empty",
};

function VaultList({
  activeView,
  items,
  selectedId,
  onSelect,
  sortBy,
  onSortChange,
}: VaultListProps) {
  const showWarnings = activeView === "all" || activeView === "favorites";

  //* Only for the Audit view; an item can be in both lists
  const reusedItems = items.filter((item) => item.isReused);
  const weakItems = items.filter((item) => item.isWeak);

  function handleToggleSort() {
    if (sortBy === "title") {
      onSortChange("updated");
    } else {
      onSortChange("title");
    }
  }

  return (
    <div className="min-w-0 overflow-hidden rounded-tl-tile bg-surface-base flex flex-col">
      <header className="flex h-12 shrink-0 items-center justify-between px-4">
        <div className="flex items-baseline gap-1.5">
          <h2 className="text-label font-medium">{VIEW_TITLES[activeView]}</h2>
          <span className="text-label text-ink-muted tabular-nums">
            {items.length}
          </span>
        </div>
        {activeView !== "trash" && (
          <button
            type="button"
            onClick={handleToggleSort}
            title="Change sort order"
            className="btn-sm text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary"
          >
            {sortBy === "title" ? "Name" : "Recent"}
          </button>
        )}
      </header>
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {items.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-3 pb-12">
            <AdytonMark size={20} className="text-ink-muted" />
            <p className="text-label text-ink-muted">
              {EMPTY_MESSAGES[activeView]}
            </p>
          </div>
        )}
        {activeView === "audit" ? (
          <>
            <AuditSection
              title="Reused passwords"
              items={reusedItems}
              selectedId={selectedId}
              onSelect={onSelect}
            />
            <AuditSection
              title="Weak passwords"
              items={weakItems}
              selectedId={selectedId}
              onSelect={onSelect}
            />
          </>
        ) : (
          items.map((item) => (
            <VaultRow
              key={item.id}
              item={item}
              isSelected={item.id === selectedId}
              onSelect={() => onSelect(item.id)}
              hasWarning={showWarnings && (item.isWeak || item.isReused)}
            />
          ))
        )}
      </div>
    </div>
  );
}

export default VaultList;
