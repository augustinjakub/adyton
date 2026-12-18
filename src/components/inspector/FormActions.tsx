import { StarIcon } from "@phosphor-icons/react";

type FormActionsProps = {
  isNew: boolean;
  canSave: boolean;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onCancel: () => void;
};

// Header buttons while editing or creating
function FormActions({
  isNew,
  canSave,
  isFavorite,
  onToggleFavorite,
  onCancel,
}: FormActionsProps) {
  return (
    <>
      <button type="button" onClick={onCancel} className="btn btn-secondary">
        Cancel
      </button>
      {/* type="submit": clicking Save and pressing Enter both send the form */}
      <button type="submit" disabled={!canSave} className="btn btn-primary">
        {isNew ? "Add item" : "Save"}
      </button>
      <button
        type="button"
        onClick={onToggleFavorite}
        title="Favorite"
        aria-label="Favorite"
        aria-pressed={isFavorite}
        className={`icon-btn size-8 ${isFavorite ? "text-signal-warning-fill" : ""}`}
      >
        <StarIcon size={18} weight={isFavorite ? "fill" : "regular"} />
      </button>
    </>
  );
}

export default FormActions;
