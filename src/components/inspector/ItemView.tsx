import { StarIcon, TrashIcon } from "@phosphor-icons/react";
import type { VaultItemDetail } from "../../types/vault";
import VaultIcon from "../VaultIcon";
import InspectorHeader from "./InspectorHeader";
import { moveToTrash, toggleFavorite } from "../../services/vaultService";
import ViewLedger from "./ViewLedger";

type ItemViewProps = {
  detail: VaultItemDetail;
  onChanged: () => void;
  onRemoved: () => void;
};

//* View only and holds no password: it only arrives when the user presses the eye
//* copy has its own backend funcitonality
function ItemView({ detail, onChanged, onRemoved }: ItemViewProps) {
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
      <InspectorHeader
        icon={
          <VaultIcon
            title={detail.title}
            website={detail.website}
            size="inspector"
          />
        }
        title={
          <h1 className="truncate text-title font-semibold">{detail.title}</h1>
        }
        subtitle="Login"
        actions={
          <>
            {/* edit mode will come later */}
            <button type="button" className="btn btn-secondary">
              Edit
            </button>
            <button
              type="button"
              title="Move to Trash"
              className="icon-btn size-8"
              onClick={handleMoveToTrash}
            >
              <TrashIcon size={18} />
            </button>
            <button
              type="button"
              title="Favorite"
              aria-label="Favorite"
              aria-pressed={detail.isFavorite}
              className={`icon-btn size-8 ${detail.isFavorite ? "text-accent" : ""}`}
              onClick={handleToggleFavorite}
            >
              <StarIcon
                size={18}
                weight={detail.isFavorite ? "fill" : "regular"}
              />
            </button>
          </>
        }
      />
      <ViewLedger detail={detail} />
    </>
  );
}

export default ItemView;
