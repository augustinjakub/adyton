import { MinusIcon, SquareIcon, XIcon } from "@phosphor-icons/react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isMac } from "../utils/vaultHelpers";

const buttonClass =
  "flex w-[46px] items-center justify-center text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink-primary";

// Windows and Linux have no native title bar (decorations: false), so we draw these.
// Sits in the top-right corner of the nearest `relative` parent.
function WindowControls() {
  // macOS keeps its own traffic lights (tauri.macos.conf.json)
  if (isMac) return null;

  return (
    <div className="absolute right-0 top-0 flex h-12.5">
      <button
        type="button"
        aria-label="Minimize"
        className={buttonClass}
        onClick={() => getCurrentWindow().minimize()}
      >
        <MinusIcon size={14} weight="light" />
      </button>
      <button
        type="button"
        aria-label="Maximize"
        className={buttonClass}
        onClick={() => getCurrentWindow().toggleMaximize()}
      >
        <SquareIcon size={12} weight="light" />
      </button>
      <button
        type="button"
        aria-label="Close"
        className="flex w-11.5 items-center justify-center text-ink-secondary transition-colors hover:bg-signal-warning-wash hover:text-signal-warning"
        onClick={() => getCurrentWindow().close()}
      >
        <XIcon size={14} weight="light" />
      </button>
    </div>
  );
}

export default WindowControls;
