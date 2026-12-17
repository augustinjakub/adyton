import type { ReactNode } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { formatShortcut } from "../utils/vaultHelpers";
import WindowControls from "./WindowControls";

type TitleBarProps = {
  palette: ReactNode;
  onOpenPalette: () => void;
};

// While the palette is open it takes the search button's place, so the
// button seems to turn into the search field
function TitleBar({ palette, onOpenPalette }: TitleBarProps) {
  return (
    <header
      data-tauri-drag-region
      className="col-span-full relative flex  items-center justify-center bg-surface-chrome"
    >
      {palette ?? (
        <button
          type="button"
          onClick={onOpenPalette}
          className="h-7 flex items-center justify-between gap-2 px-2.5 w-100 rounded-sharp bg-surface-elevated border border-border-hairline text-label text-ink-muted
        shadow-sm transition-colors hover:border-ink-muted/30 hover:text-ink-secondary"
        >
          <span className="flex items-center gap-2">
            {/* Same 20 px box as the palette's field and row icons, so the text lines up */}
            <span className="flex size-5 shrink-0 items-center justify-center">
              <MagnifyingGlassIcon size={13} />
            </span>
            <span>Search or run command...</span>
          </span>
          <kbd className="kbd">{formatShortcut("K")}</kbd>
        </button>
      )}
      <WindowControls />
    </header>
  );
}

export default TitleBar;
