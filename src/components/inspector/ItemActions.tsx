import { StarIcon, TrashIcon } from "@phosphor-icons/react";
import { moveToTrash, toggleFavorite } from "../../services/vaultService";
import type { VaultItemDetail } from "../../types/vault";
import { formatShortcut } from "../../utils/vaultHelpers";

type ItemActionsProps = {
  detail: VaultItemDetail;
  onChanged: () => void;
  onRemoved: () => void;
  onEdit: () => void;
};

// Header buttons for an item that isn't in Trash
function ItemActions({
  detail,
  onChanged,
  onRemoved,
  onEdit,
}: ItemActionsProps) {
  async function handleToggleFavorite() {
    await toggleFavorite(detail.id);
    onChanged();
  }

  async function handleMoveToTrash() {
    await moveToTrash(detail.id);
    onRemoved();
  }

  return (
    <>
      <button
        type="button"
        onClick={onEdit}
        title={`Edit (${formatShortcut("E")})`}
        className="btn btn-secondary"
      >
        Edit
      </button>
      <button
        type="button"
        onClick={handleMoveToTrash}
        title="Move to Trash"
        aria-label="Move to Trash"
        className="icon-btn size-8"
      >
        <TrashIcon size={18} />
      </button>
      <button
        type="button"
        onClick={handleToggleFavorite}
        title="Favorite"
        aria-label="Favorite"
        aria-pressed={detail.isFavorite}
        className={`icon-btn size-8 ${detail.isFavorite ? "text-signal-warning-fill" : ""}`}
      >
        <StarIcon size={18} weight={detail.isFavorite ? "fill" : "regular"} />
      </button>
    </>
  );
}

export default ItemActions;
