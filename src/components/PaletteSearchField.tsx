import { MagnifyingGlassIcon } from "@phosphor-icons/react";

type PaletteSearchFieldProps = {
  query: string;
  activeRowId: string | undefined;
  onQueryChange: (query: string) => void;
};

// Built like the title bar's search button, so nothing moves when it turns into this
function PaletteSearchField({
  query,
  activeRowId,
  onQueryChange,
}: PaletteSearchFieldProps) {
  return (
    <div className="flex h-7.5 items-center gap-2 px-2.5">
      <span className="flex size-5 shrink-0 items-center justify-center text-ink-muted">
        <MagnifyingGlassIcon size={13} />
      </span>
      <div className="relative min-w-0 flex-1 text-label">
        {/* Own placeholder, WebKit draws input text half a pixel higher and it jumped */}
        {query === "" && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 text-ink-muted"
          >
            Search or run a command
          </span>
        )}
        {/* Focus stays here, it tells screen readers which row is active */}
        <input
          type="text"
          role="combobox"
          aria-expanded={activeRowId !== undefined}
          aria-controls="palette-results"
          aria-activedescendant={activeRowId}
          aria-label="Search items and commands"
          autoFocus
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          spellCheck={false}
          autoComplete="off"
          className="h-4.5 w-full bg-transparent outline-none"
        />
      </div>
      <kbd className="kbd">Esc</kbd>
    </div>
  );
}

export default PaletteSearchField;
