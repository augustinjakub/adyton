import type { ReactNode } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { formatShortcut } from "../utils/vaultHelpers";
import WindowControls from "./WindowControls";

type TitleBarProps = {
  palette: ReactNode;
  onOpenPalette: () => void;
};

// The palette takes the search button's place, so the button seems to turn into the field
function TitleBar({ palette, onOpenPalette }: TitleBarProps) {
  return (
    <header
      data-tauri-drag-region
      className="col-span-full relative flex items-center justify-center bg-surface-chrome"
    >
      {palette ?? (
        <button
          type="button"
          onClick={onOpenPalette}
          className="h-8 flex items-center justify-between gap-2 border border-transparent px-2.5 w-110 rounded-sharp bg-surface-control text-label text-ink-muted shadow-glass transition-colors hover:bg-surface-control-hover hover:text-ink-secondary"
        >
          {/* Transparent border like the palette's, so the text doesn't shift on open */}
          <span className="flex items-center gap-2">
            {/* Same 20px box as the palette icons, so the text lines up */}
            <span className="flex size-5 shrink-0 items-center justify-center">
              <MagnifyingGlassIcon size={13} />
            </span>
            <span>Search or run a command</span>
          </span>
          <kbd className="kbd">{formatShortcut("K")}</kbd>
        </button>
      )}
      <WindowControls />
    </header>
  );
}

export default TitleBar;
