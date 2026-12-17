import { useEffect, useState, type ReactNode } from "react";
import { copyItemSecret } from "../../services/vaultService";

type CopyValueProps = {
  itemId: string;
  field: "password" | "username";
  className?: string;
  children: ReactNode;
};

// The value itself is the copy button, like Apple Passwords copying goes
// through the backend
function CopyValue({
  itemId,
  field,
  className = "",
  children,
}: CopyValueProps) {
  // null = nothing copied just now. A number = the "Copied" note is showing
  const [clearSeconds, setClearSeconds] = useState<number | null>(null);

  useEffect(() => {
    if (clearSeconds === null) return;
    const timer = setTimeout(() => setClearSeconds(null), 2000);
    return () => clearTimeout(timer);
  }, [clearSeconds]);

  async function handleCopy() {
    const seconds = await copyItemSecret(itemId, field);
    setClearSeconds(seconds);
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={`Click to copy ${field}`}
      aria-label={`Copy ${field}`}
      className={`-ml-2 inline-flex min-h-6 max-w-full min-w-0 cursor-pointer items-center rounded-sharp px-2 text-left transition-colors hover:bg-surface-subtle ${className}`}
    >
      {clearSeconds === null ? (
        children
      ) : (
        <span role="status" className="truncate text-label text-signal-success">
          Copied, clears in {clearSeconds}s
        </span>
      )}
    </button>
  );
}

export default CopyValue;
