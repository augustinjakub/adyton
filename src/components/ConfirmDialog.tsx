import DialogScrim from "./DialogScrim";

type ConfirmDialogProps = {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

// A small "are you sure?" for actions that can't be undone
function ConfirmDialog({
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <DialogScrim onClose={onCancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="w-80 glass-panel p-5"
      >
        <h2 id="confirm-title" className="text-title font-semibold">
          {title}
        </h2>
        <p className="mt-1 text-label text-ink-secondary">{message}</p>
        <div className="mt-5 flex justify-end gap-2">
          {/* Focused first: Enter by accident deletes nothing */}
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="btn btn-ghost"
          >
            Cancel
          </button>
          <button type="button" onClick={onConfirm} className="btn btn-danger">
            {confirmLabel}
          </button>
        </div>
      </div>
    </DialogScrim>
  );
}

export default ConfirmDialog;
