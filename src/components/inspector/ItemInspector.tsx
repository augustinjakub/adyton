import { useEffect, useState } from "react";
import { getVaultItemDetail } from "../../services/vaultService";
import type { VaultItemDetail } from "../../types/vault";
import AdytonMark from "../AdytonMark";
import ItemView from "./ItemView";

type ItemInspectorProps = {
  selectedId: string | null;
  onItemsChanged: () => void;
  onItemRemoved: () => void;
  onSelectItem: (id: string) => void;
};

function ItemInspector({
  selectedId,
  onItemsChanged,
  onItemRemoved,
  onSelectItem,
}: ItemInspectorProps) {
  const [detail, setDetail] = useState<VaultItemDetail | null>(null);
  //* Goes up only every change so the effect reloads the detail again
  const [reloadCount, setReloadCount] = useState(0);

  //* Decrypt on demand load the detail only after a click, again on every new click
  useEffect(() => {
    if (selectedId === null) return;

    let ignore = false;
    async function loadDetail(id: string) {
      const result = await getVaultItemDetail(id);
      //* A late answer for an older click must not overwrite the newer one
      if (!ignore) setDetail(result);
    }

    loadDetail(selectedId);

    return () => {
      ignore = true;
    };
  }, [selectedId, reloadCount]);

  function handleChanged() {
    setReloadCount(reloadCount + 1);
    onItemsChanged();
  }

  // Also true between a new click and its answer, so the previous item
  // never shows under the new selection
  if (detail === null || detail.id !== selectedId) {
    return (
      <div className="flex min-w-0 flex-col items-center justify-center gap-3 bg-surface-inspector pb-12">
        <AdytonMark size={20} className="text-ink-muted" />
        <p className="text-label text-ink-muted">No item selected</p>
      </div>
    );
  }

  return (
    <div className="min-w-0 overflow-y-auto bg-surface-inspector ">
      <div className="max-w-2xl px-10 py-7">
        <ItemView
          detail={detail}
          onChanged={handleChanged}
          onRemoved={onItemRemoved}
          onSelectItem={onSelectItem}
        />
      </div>
    </div>
  );
}

export default ItemInspector;
