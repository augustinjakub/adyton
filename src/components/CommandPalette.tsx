import { useState, type KeyboardEvent } from "react";
import type { ActiveView } from "../types/navigation";
import type { VaultItemSummary } from "../types/vault";
import {
  getActionRows,
  getItemRows,
  type PaletteRow,
} from "../utils/paletteRows";
import useEscapeKey from "../hooks/useEscapeKey";
import PaletteSearchField from "./PaletteSearchField";
import PaletteResults, { paletteRowId } from "./PaletteResults";

type CommandPaletteProps = {
  items: VaultItemSummary[];
  onOpenItem: (id: string) => void;
  onNewItem: () => void;
  onSelectView: (view: ActiveView) => void;
  onOpenSettings: () => void;
  onLock: () => void;
  onClose: () => void;
};

function CommandPalette({
  items,
  onOpenItem,
  onNewItem,
  onSelectView,
  onOpenSettings,
  onLock,
  onClose,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  useEscapeKey(onClose);

  const cleanQuery = query.trim().toLowerCase();
  const rows = [
    ...getItemRows(items, cleanQuery, onOpenItem),
    ...getActionRows(cleanQuery, {
      onNewItem,
      onSelectView,
      onOpenSettings,
      onLock,
    }),
  ];

  // A new query means a new list, so start at the top
  function handleQueryChange(newQuery: string) {
    setQuery(newQuery);
    setActiveIndex(0);
  }

  // Click and Enter both end here, close first then run the row
  function runRow(row: PaletteRow) {
    onClose();
    row.run();
  }

  function moveActive(newIndex: number) {
    setActiveIndex(newIndex);
    // The row already exists, so it can be scrolled to before the re-render
    const row = document.getElementById(paletteRowId(newIndex));
    if (row) row.scrollIntoView({ block: "nearest" });
  }

  // Keys from the search field bubble up to here
  function handleKeyDown(event: KeyboardEvent) {
    if (rows.length === 0) return;

    // Otherwise the arrows would move the caret
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveActive(activeIndex < rows.length - 1 ? activeIndex + 1 : 0);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveActive(activeIndex > 0 ? activeIndex - 1 : rows.length - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      runRow(rows[activeIndex]);
    }
  }

  return (
    <>
      {/* Dims the window and catches a click outside */}
      <div onClick={onClose} className="fixed inset-0 z-40 bg-scrim" />
      {/* Keeps the search button's place, the panel grows down from it */}
      <div className="relative z-50 h-8 w-110">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
          onKeyDown={handleKeyDown}
          className="absolute inset-x-0 top-0 glass-panel"
        >
          <PaletteSearchField
            query={query}
            activeRowId={
              rows.length > 0 ? paletteRowId(activeIndex) : undefined
            }
            onQueryChange={handleQueryChange}
          />
          <PaletteResults
            rows={rows}
            activeIndex={activeIndex}
            onHover={setActiveIndex}
            onRun={runRow}
          />
        </div>
      </div>
    </>
  );
}

export default CommandPalette;
