import { ArrowUpRightIcon } from "@phosphor-icons/react";
import type { VaultItemDetail } from "../../types/vault";
import { openSafeWebsite } from "../../utils/vaultHelpers";
import LedgerRow from "./LedgerRow";
import PasswordRow from "./PasswordRow";
import CopyValue from "./CopyValue";

type ViewLedgerProps = {
  detail: VaultItemDetail;
};

// "Nov 26, 2026" for example
const DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

// Empty fields keep their row, so nothing jumps on Edit
const NONE = <p className="leading-6 text-ink-muted">None</p>;

// Every value is one 24px line, the same height as the inputs in edit mode
function ViewLedger({ detail }: ViewLedgerProps) {
  return (
    <>
      <div className="border-t border-border-inner">
        <LedgerRow label="Username">
          {detail.username ? (
            <CopyValue key={detail.id} itemId={detail.id} field="username">
              <span className="truncate">{detail.username}</span>
            </CopyValue>
          ) : (
            NONE
          )}
        </LedgerRow>
        <LedgerRow label="Password">
          {/* key, so a new item always starts hidden */}
          <PasswordRow
            key={detail.id}
            itemId={detail.id}
            strength={detail.strength}
          />
        </LedgerRow>
        <LedgerRow label="Website">
          {detail.website ? (
            <button
              type="button"
              onClick={() => openSafeWebsite(detail.website)}
              title="Open in browser"
              className="inline-flex max-w-full cursor-pointer items-center gap-1 font-mono text-label leading-6 hover:underline"
            >
              <span className="truncate">{detail.website}</span>
              <ArrowUpRightIcon size={13} className="shrink-0 text-ink-muted" />
            </button>
          ) : (
            NONE
          )}
        </LedgerRow>
        <LedgerRow label="Notes">
          {detail.notes ? (
            <p className="whitespace-pre-wrap wrap-break-word leading-6 text-ink-secondary select-text">
              {detail.notes}
            </p>
          ) : (
            NONE
          )}
        </LedgerRow>
      </div>
      <div className="mt-5 flex gap-5 text-micro text-ink-muted">
        <span>Updated {DATE_FORMAT.format(detail.updatedAt)}</span>
        <span>Created {DATE_FORMAT.format(detail.createdAt)}</span>
      </div>
    </>
  );
}

export default ViewLedger;
