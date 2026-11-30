import type { KeyboardEvent, MouseEvent } from "react";

type ConfirmDialogProps = {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

// A small are you sure? overlay for actions that can't be undone.
function ConfirmDialog({
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  //can click the button but than move out of it so it gets cancelled
  function handleScrimClick(event: MouseEvent) {
    if (event.target === event.currentTarget) onCancel();
  }

  // Esc on the focused button bubbles up to here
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
          aria-labelledby="confirm-title"
          className="w-80 rounded-sharp border border-border-hairline bg-surface-elevated p-5 shadow-overlay"
        >
          <h2 id="confirm-title" className="text-title font-semibold">
            {title}
          </h2>
          <p className="mt-1 text-label text-ink-secondary">{message}</p>
          <div className="mt-5 flex justify-end gap-2">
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
              onClick={onConfirm}
              className="btn btn-danger"
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    );
}
export default ConfirmDialog