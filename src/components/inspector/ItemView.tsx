import type { VaultItemDetail } from "../../types/vault";
import VaultIcon from "../VaultIcon";
import InspectorHeader from "./InspectorHeader";
import ViewLedger from "./ViewLedger";
import InspectorCallout from "./InspectorCallout";
import ItemActions from "./ItemActions";
import TrashActions from "./TrashActions";

type ItemViewProps = {
  detail: VaultItemDetail;
  onChanged: () => void;
  onRemoved: () => void;
  onSelectItem: (id: string) => void;
  onEdit: () => void;
  onGenerateNew: () => void;
};

//* View only and holds no password
function ItemView({
  detail,
  onChanged,
  onRemoved,
  onSelectItem,
  onEdit,
  onGenerateNew,
}: ItemViewProps) {
  const isInTrash = detail.deletedAt !== null;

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
        subtitle={isInTrash ? "In Trash, read-only until restored" : "Login"}
        actions={
          isInTrash ? (
            <TrashActions
              itemId={detail.id}
              itemTitle={detail.title}
              onRemoved={onRemoved}
            />
          ) : (
            <ItemActions
              detail={detail}
              onChanged={onChanged}
              onRemoved={onRemoved}
              onEdit={onEdit}
            />
          )
        }
      />
      <InspectorCallout
        detail={detail}
        onSelectItem={onSelectItem}
        onGenerateNew={onGenerateNew}
      />
      <ViewLedger detail={detail} />
    </>
  );
}

export default ItemView;
