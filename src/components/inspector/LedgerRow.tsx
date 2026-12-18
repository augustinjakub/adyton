import type { ReactNode } from "react";

type LedgerRowProps = {
  label: string;
  children: ReactNode;
};

// Shared by view and edit mode, so labels and values stay in place
function LedgerRow({ label, children }: LedgerRowProps) {
  return (
    <div className="group grid grid-cols-[104px_1fr] gap-4 border-b border-border-inner py-3.5">
      <span className="text-label leading-6 text-ink-muted">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export default LedgerRow;
