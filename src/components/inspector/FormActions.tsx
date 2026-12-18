import FavoriteButton from "./FavoriteButton";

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
      <FavoriteButton isFavorite={isFavorite} onToggle={onToggleFavorite} />
    </>
  );
}

export default FormActions;
