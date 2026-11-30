import { useState } from "react";
import { ArrowCounterClockwiseIcon, TrashIcon } from "@phosphor-icons/react";
import {
  deletePermanently,
  restoreFromTrash,
} from "../../services/vaultService";
import ConfirmDialog from "../ConfirmDialog";

type TrashActionsProps = {
  itemId: string;
  itemTitle: string;
  onRemoved: () => void;
};

// Header buttons for an item in Trash. It's read-only, so no Edit and no star
function TrashActions({ itemId, itemTitle, onRemoved }: TrashActionsProps) {
  const [isConfirming, setIsConfirming] = useState(false);

  async function handleRestore() {
    await restoreFromTrash(itemId);
    onRemoved();
  }

  async function handleDelete() {
    await deletePermanently(itemId);
    onRemoved();
  }

  return (
    <>
      <button
        type="button"
        onClick={handleRestore}
        className="btn btn-secondary"
      >
        <ArrowCounterClockwiseIcon size={16} />
        Restore
      </button>
      <button
        type="button"
        onClick={() => setIsConfirming(true)}
        className="btn btn-danger"
      >
        <TrashIcon size={16} />
        Delete Forever
      </button>
      {isConfirming && (
        <ConfirmDialog
          title={`Delete “${itemTitle}” forever?`}
          message="This can't be undone."
          confirmLabel="Delete Forever"
          onConfirm={handleDelete}
          onCancel={() => setIsConfirming(false)}
        />
      )}
    </>
  );
}

export default TrashActions;
