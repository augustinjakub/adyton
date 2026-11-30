import { useEffect, useState } from "react";
import { getVaultItemDetail } from "../../services/vaultService";
import type { VaultItemDetail } from "../../types/vault";
import AdytonMark from "../AdytonMark";
import ItemView from "./ItemView";
import type { VaultSelection } from "../../types/navigation";
import { getSelectedId } from "../../utils/vaultHelpers";
import ItemForm from "./ItemForm";

type ItemInspectorProps = {
  selection: VaultSelection;
  onItemsChanged: () => void;
  onItemRemoved: () => void;
  onSelectItem: (id: string) => void;
  onEdit: (id: string, withNewPassword: boolean) => void;
  onCancel: () => void;
  onSaved: (id: string) => void;
};

function ItemInspector({
  selection,
  onItemsChanged,
  onItemRemoved,
  onSelectItem,
  onEdit,
  onCancel,
  onSaved,
}: ItemInspectorProps) {
  const [detail, setDetail] = useState<VaultItemDetail | null>(null);
  //* Goes up only every change so the effect reloads the detail again
  const [reloadCount, setReloadCount] = useState(0);
  const selectedId = getSelectedId(selection);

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

  // After an edit the id stays the same
  function handleSaved(id: string) {
    setReloadCount(reloadCount + 1);
    onSaved(id);
  }

  // A new item has nothing to load
  if (selection.mode === "new") {
    return (
      <div className="min-w-0 overflow-y-auto bg-surface-inspector">
        <div className="max-w-2xl px-10 py-7">
          <ItemForm
          key={"new"}
            detail={null}
            withNewPassword={false}
            onCancel={onCancel}
            onSaved={handleSaved}
            onSelectItem={onSelectItem}
          />
        </div>
      </div>
    );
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
        {selection.mode === "edit" ? (
          <ItemForm
          key={detail.id}
            detail={detail}
            withNewPassword={selection.withNewPassword}
            onCancel={onCancel}
            onSaved={handleSaved}
            onSelectItem={onSelectItem}
          />
        ) : (
          <ItemView
            detail={detail}
            onChanged={handleChanged}
            onRemoved={onItemRemoved}
            onSelectItem={onSelectItem}
            onEdit={() => onEdit(detail.id, false)}
            onGenerateNew={() => onEdit(detail.id, true)}
          />
        )}
      </div>
    </div>
  );
}

export default ItemInspector;
