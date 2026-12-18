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
  //* Goes up after every change, so the effect loads the detail again
  const [reloadCount, setReloadCount] = useState(0);
  const selectedId = getSelectedId(selection);

  //* Decrypt on demand: the detail loads only after a click, again for every new click
  useEffect(() => {
    if (selectedId === null) {
      // The logo page forgets the last item, so the next click never shows it
      setDetail(null);
      return;
    }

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

  // A new click whose detail hasn't arrived yet: the old item stays, frozen
  const isLoading =
    selectedId !== null && detail !== null && detail.id !== selectedId;

  let content;
  if (selection.mode === "new") {
    // A new item has nothing to load
    content = (
      <ItemForm
        key="new"
        detail={null}
        withNewPassword={false}
        onCancel={onCancel}
        onSaved={handleSaved}
        onSelectItem={onSelectItem}
      />
    );
  } else if (selectedId === null || detail === null) {
    // Nothing loaded yet: the logo page stays until the item arrives
    return (
      <div className="flex min-w-0 flex-col items-center justify-center gap-3 bg-surface-inspector pb-12">
        <AdytonMark size={20} className="text-ink-muted" />
        <p className="text-label text-ink-muted">No item selected</p>
      </div>
    );
  } else if (isLoading && selection.mode === "edit") {
    // Edit never opens on the old item (⌘E while loading): it would decrypt
    // and save the wrong item
    return <div className="min-w-0 bg-surface-inspector" />;
  } else if (selection.mode === "edit") {
    content = (
      <ItemForm
        key={detail.id}
        detail={detail}
        withNewPassword={selection.withNewPassword}
        onCancel={onCancel}
        onSaved={handleSaved}
        onSelectItem={onSelectItem}
      />
    );
  } else {
    content = (
      <ItemView
        detail={detail}
        onChanged={handleChanged}
        onRemoved={onItemRemoved}
        onSelectItem={onSelectItem}
        onEdit={() => onEdit(detail.id, false)}
        onGenerateNew={() => onEdit(detail.id, true)}
      />
    );
  }

  // One scroll pane for new, edit and view, so switching never remounts it
  return (
    <div className="min-w-0 overflow-y-auto bg-surface-inspector">
      {/* inert: the old item can't be clicked, copied or focused */}
      <div inert={isLoading} className="max-w-2xl px-10 py-7">
        {content}
      </div>
    </div>
  );
}

export default ItemInspector;
