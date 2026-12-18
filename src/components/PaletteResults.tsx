import type { PaletteRow } from "../utils/paletteRows";

type PaletteResultsProps = {
  rows: PaletteRow[];
  activeIndex: number;
  onHover: (index: number) => void;
  onRun: (row: PaletteRow) => void;
};

export function paletteRowId(index: number) {
  return `palette-row-${index}`;
}

// Rows are options, not buttons: focus stays in the search field, which
// points at the active row (aria-activedescendant)
function PaletteResults({
  rows,
  activeIndex,
  onHover,
  onRun,
}: PaletteResultsProps) {
  if (rows.length === 0) {
    return (
      <p className="py-1.5 pl-9.5 text-label text-ink-muted">No results</p>
    );
  }

  return (
    // Top padding: a gap under the field; bottom: the last row is never cut in half
    <div
      id="palette-results"
      role="listbox"
      aria-label="Results"
      className="max-h-80 overflow-y-auto p-1"
    >
      {rows.map((row, index) => {
        const isActive = index === activeIndex;
        return (
          // Rows hold no state, so the index is a safe key (two items can share a title)
          <div
            key={index}
            id={paletteRowId(index)}
            role="option"
            aria-selected={isActive}
            onClick={() => onRun(row)}
            onMouseMove={() => onHover(index)}
            className={`flex items-center gap-2 rounded-sharp px-1.5 py-1 ${isActive ? "bg-surface-selected" : ""}`}
          >
            <span className="flex size-5 shrink-0 items-center justify-center text-ink-secondary">
              {row.icon}
            </span>
            <span className="max-w-[60%] shrink-0 truncate">{row.label}</span>
            {row.detail && (
              <span className="min-w-0 truncate text-label text-ink-muted">
                {row.detail}
              </span>
            )}
            {row.shortcut && (
              <kbd className="kbd ml-auto">{row.shortcut}</kbd>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default PaletteResults;
