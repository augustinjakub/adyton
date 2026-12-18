import type { ReactNode } from "react";
import type { VaultItemDetail } from "../../types/vault";

type InspectorCalloutProps = {
  detail: VaultItemDetail;
  onSelectItem: (id: string) => void;
  onGenerateNew?: () => void; // left out in edit mode
};

// The red dot, the reason and the fix, under the header
function InspectorCallout({
  detail,
  onSelectItem,
  onGenerateNew,
}: InspectorCalloutProps) {
  let message: ReactNode = null;
  if (detail.reusedWith.length > 0) {
    message = (
      <>
        Shared with{" "}
        {detail.reusedWith.map((sibling, index) => (
          <span key={sibling.id}>
            {index > 0 && ", "}
            <button
              type="button"
              onClick={() => onSelectItem(sibling.id)}
              className="cursor-pointer text-ink-primary underline decoration-border-hairline underline-offset-2 hover:decoration-ink-primary"
            >
              {sibling.title}
            </button>
          </span>
        ))}
      </>
    );
  } else if (detail.isWeak) {
    message = "Weak password";
  }

  // Trash is read-only, so no fix there
  if (message === null || detail.deletedAt !== null) return null;

  return (
    <div className="mb-5 flex items-center gap-2.5 text-label">
      <span className="size-1.5 shrink-0 rounded-full bg-signal-danger-fill" />
      <p className="min-w-0 truncate text-ink-secondary">{message}</p>
      {onGenerateNew !== undefined && (
        <button
          type="button"
          onClick={onGenerateNew}
          className="ml-auto shrink-0 cursor-pointer font-medium hover:underline"
        >
          Generate new
        </button>
      )}
    </div>
  );
}

export default InspectorCallout;
