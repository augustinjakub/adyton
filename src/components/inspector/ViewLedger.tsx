import { ArrowUpRightIcon } from "@phosphor-icons/react";
import type { VaultItemDetail } from "../../types/vault";
import { openSafeWebsite } from "../../utils/vaultHelpers";
import LedgerRow from "./LedgerRow";

type ViewLedgerProps = {
  detail: VaultItemDetail;
};

// "Nov 26, 2026" for example
const DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

// Always 12 dots, whatever the password, so the mask doesn't leak its length
const MASK_DOTS = Array.from({ length: 12 });

// Empty fields keep their row, so nothing appears when the user presses Edit
const NONE = <p className="leading-6 text-ink-muted">None</p>;

// The read-only rows of view mode. Every single-line value is one 24px line
// (leading-6), the same height as the inputs in edit mode
function ViewLedger({ detail }: ViewLedgerProps) {
  return (
    <>
      <div className="border-t border-border-inner">
        <LedgerRow label="Username">
          {detail.username ? (
            <p className="truncate leading-6 select-text">{detail.username}</p>
          ) : (
            NONE
          )}
        </LedgerRow>
        <LedgerRow label="Password">
          {detail.strength ? (
            <span
              role="img"
              aria-label="Hidden password"
              className="flex h-6 items-center gap-1.5"
            >
              {MASK_DOTS.map((_, index) => (
                <span
                  key={index}
                  className="size-1.5 rounded-full bg-ink-primary"
                />
              ))}
            </span>
          ) : (
            NONE
          )}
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
