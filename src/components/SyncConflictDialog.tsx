import type { KeyboardEvent, MouseEvent } from "react";
import { CloudIcon, LaptopIcon } from "@phosphor-icons/react";
import type { SyncKeep } from "../types/vault";

type SyncConflictDialogProps = {
  onKeep: (keep: SyncKeep) => void;
  onCancel: () => void;
};

// Both devices changed since the last sync: the user picks one copy
function SyncConflictDialog({ onKeep, onCancel }: SyncConflictDialogProps) {
  function handleScrimClick(event: MouseEvent) {
    if (event.target === event.currentTarget) onCancel();
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") onCancel();
  }

  return (
    <div
      onClick={handleScrimClick}
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-50 flex items-center justify-center bg-scrim"
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="conflict-title"
        className="w-96 glass-panel p-5"
      >
        <h2 id="conflict-title" className="text-title font-semibold">
          Both devices changed
        </h2>
        <p className="mt-1 text-label text-ink-secondary">
          Pick the copy to keep. The other copy's changes are lost.
        </p>

        {/* Two equal choices, so neither gets the black primary button */}
        <div className="-mx-2 mt-4 flex flex-col gap-0.5">
          <button
            type="button"
            onClick={() => onKeep("thisDevice")}
            className="flex w-full cursor-pointer items-center gap-3 rounded-sharp px-2 py-2 text-left hover:bg-surface-selected"
          >
            <LaptopIcon size={20} weight="light" className="shrink-0 text-ink-secondary" />
            <span>
              <span className="block font-medium">This device</span>
              <span className="block text-label text-ink-secondary">
                Upload it and replace the server's copy
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => onKeep("server")}
            className="flex w-full cursor-pointer items-center gap-3 rounded-sharp px-2 py-2 text-left hover:bg-surface-selected"
          >
            <CloudIcon size={20} weight="light" className="shrink-0 text-ink-secondary" />
            <span>
              <span className="block font-medium">The server's copy</span>
              <span className="block text-label text-ink-secondary">
                Download it and replace this device's copy
              </span>
            </span>
          </button>
        </div>

        <div className="mt-4 flex justify-end">
          {/* Focused first: doing nothing is the safe choice */}
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="btn btn-ghost"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export default SyncConflictDialog;
