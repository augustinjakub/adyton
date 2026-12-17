import type { KeyboardEvent, MouseEvent } from "react";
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
        className="w-96 rounded-sharp border border-border-hairline bg-surface-elevated p-5 shadow-overlay"
      >
        <h2 id="conflict-title" className="text-title font-semibold">
          Both devices changed
        </h2>
        <p className="mt-1 text-label text-ink-secondary">
          This device and another one changed the vault since the last sync.
          Choose which copy to keep. The other copy's changes are lost.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          {/* Cancel first and focused: doing nothing is the safe choice */}
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="btn btn-secondary"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onKeep("server")}
            className="btn btn-secondary"
          >
            Keep the server's
          </button>
          <button
            type="button"
            onClick={() => onKeep("thisDevice")}
            className="btn btn-primary"
          >
            Keep this device
          </button>
        </div>
      </div>
    </div>
  );
}

export default SyncConflictDialog;
