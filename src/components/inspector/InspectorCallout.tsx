import type { ReactNode } from "react";
import { WarningCircleIcon } from "@phosphor-icons/react";
import type { VaultItemDetail } from "../../types/vault";

type InspectorCalloutProps = {
  detail: VaultItemDetail;
  onSelectItem: (id: string) => void;
};

// One warning line under the header
function InspectorCallout({ detail, onSelectItem }: InspectorCalloutProps) {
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
              className="cursor-pointer font-medium text-ink-primary underline decoration-border-hairline underline-offset-2 hover:text-accent"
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

  return (
    <p className="mb-5 border-l-2 border-signal-warning py-0.5 pl-3 text-label text-ink-secondary">
      {message}
    </p>
  );
}

export default InspectorCallout;
