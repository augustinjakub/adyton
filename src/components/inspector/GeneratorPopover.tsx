import { useEffect, useState, type KeyboardEvent } from "react";
import { ShuffleIcon } from "@phosphor-icons/react";
import { generatePassword } from "../../services/vaultService";
import HighlightedPassword from "../HighlightedPassword";

type GeneratorPopoverProps = {
  onUse: (password: string) => void;
  onClose: () => void;
};

// A passphrase with a word count. Every candidate comes from the backend
function GeneratorPopover({ onUse, onClose }: GeneratorPopoverProps) {
  const [wordCount, setWordCount] = useState(4);
  // Goes up on "generate another", so the effect runs again
  const [regenerateCount, setRegenerateCount] = useState(0);
  const [preview, setPreview] = useState("");

  useEffect(() => {
    let ignore = false;
    async function generate() {
      // Extras on: a digit and a symbol pass most sites' password rules
      const result = await generatePassword({
        kind: "passphrase",
        wordCount,
        includeExtras: true,
      });
      // Dragging the slider asks many times; only the newest answer counts
      if (!ignore) setPreview(result);
    }
    generate();

    return () => {
      ignore = true;
    };
  }, [wordCount, regenerateCount]);

  // Esc from the focused button bubbles up to here
  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") onClose();
  }

  return (
    <>
      {/* Invisible layer under the popover: a click outside closes it */}
      <div onClick={onClose} className="fixed inset-0 z-20" />
      <div
        role="dialog"
        aria-label="Password generator"
        onKeyDown={handleKeyDown}
        className="absolute top-full right-0 z-30 mt-2 w-80 rounded-sharp border border-border-hairline bg-surface-elevated p-3 shadow-overlay"
      >
        <div className="flex items-start gap-2">
          <p aria-live="polite" className="min-h-6 flex-1 font-mono leading-6 break-all">
            <HighlightedPassword password={preview} />
          </p>
          <button
            type="button"
            autoFocus
            onClick={() => setRegenerateCount(regenerateCount + 1)}
            title="Generate another"
            aria-label="Generate another"
            className="icon-btn size-6"
          >
            <ShuffleIcon size={15} />
          </button>
        </div>
        <div className="mt-3 flex items-center gap-3 text-label text-ink-secondary">
          <input
            type="range"
            min={3}
            max={8}
            value={wordCount}
            onChange={(e) => setWordCount(Number(e.target.value))}
            aria-label="Words"
            className="flex-1 cursor-pointer accent-accent"
          />
          <span className="tabular-nums">{wordCount} words</span>
          <button
            type="button"
            onClick={() => onUse(preview)}
            disabled={preview === ""}
            className="btn-sm btn-primary"
          >
            Use
          </button>
        </div>
      </div>
    </>
  );
}

export default GeneratorPopover;
