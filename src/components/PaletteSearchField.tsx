import { MagnifyingGlassIcon } from "@phosphor-icons/react";

type PaletteSearchFieldProps = {
  query: string;
  activeRowId: string | undefined;
  onQueryChange: (query: string) => void;
};

// Built like the title bar's search button (same padding, icon box and
// text), so nothing moves when the button turns into this field
function PaletteSearchField({
  query,
  activeRowId,
  onQueryChange,
}: PaletteSearchFieldProps) {
  return (
    <div className="flex h-6.5 items-center gap-2 px-2.5">
      <span className="flex size-5 shrink-0 items-center justify-center text-ink-muted">
        <MagnifyingGlassIcon size={13} />
      </span>
      <div className="relative min-w-0 flex-1 text-label">
        {/* Our own placeholder, a span like the button's text: WebKit draws an
            input's text half a pixel higher, so the native one jumped */}
        {query === "" && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 text-ink-muted"
          >
            Search or run command...
          </span>
        )}
        {/* Focus never leaves this field; it tells screen readers which row is active */}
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
