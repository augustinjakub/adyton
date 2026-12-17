import type { ReactNode } from "react";
import { WarningCircleIcon } from "@phosphor-icons/react";
import type { VaultItemDetail } from "../../types/vault";

type InspectorCalloutProps = {
  detail: VaultItemDetail;
  onSelectItem: (id: string) => void;
  onGenerateNew?: () => void; // left out in edit mode, where shuffle is right there
};

// One warning line under the header
function InspectorCallout({
  detail,
  onSelectItem,
  onGenerateNew,
}: InspectorCalloutProps) {
  let message: ReactNode = null;
  if (detail.deletedAt !== null) {
    message = (
      <>
        <WarningCircleIcon
          size={14}
          weight="fill"
          className="mr-1.5 inline align-text-bottom text-signal-warning"
        />
        This item is in Trash and read-only until restored.
      </>
    );
  } else if (detail.reusedWith.length > 0) {
    message = (
      <>
        Shared with{" "}
        {detail.reusedWith.map((sibling, index) => (
          <span key={sibling.id}>
            {index > 0 && ", "}
            <button
              type="button"
              onClick={() => onSelectItem(sibling.id)}
              className="cursor-pointer font-medium text-ink-primary underline decoration-border-hairline underline-offset-2 hover:decoration-ink-primary"
            >
              {sibling.title}
            </button>
          </span>
        ))}
      </>
    );
  } else if (detail.isWeak) {
    message = "Weak password. Replace it to secure this login.";
  }

  if (message === null) return null;

  // Trash is read-only, so only the reused and weak lines offer a fix
  const canGenerate = detail.deletedAt === null && onGenerateNew !== undefined;

  return (
    <div className="mb-5 flex items-center justify-between gap-4 border-l-2 border-signal-warning-fill py-0.5 pl-3">
      <p className="text-label text-ink-secondary">{message}</p>
      {canGenerate && (
        <button
          type="button"
          onClick={onGenerateNew}
          className="shrink-0 cursor-pointer text-label font-medium text-signal-warning hover:underline"
        >
          Generate new
        </button>
      )}
    </div>
  );
}

export default InspectorCallout;
