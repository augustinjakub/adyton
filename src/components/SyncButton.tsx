import { ArrowsClockwiseIcon } from "@phosphor-icons/react";
import type { SyncMessage } from "../hooks/useSync";
import NavRailItem from "./NavRailItem";

type SyncButtonProps = {
  isSyncing: boolean;
  isSpinning: boolean;
  message: SyncMessage | null;
  onSync: () => void;
  onTurnFinished: () => void;
};

const TONE_COLORS = {
  changed: "text-signal-success",
  unchanged: "text-ink-secondary",
  error: "text-signal-danger",
};

// The rail's Sync button with its short result next to it
function SyncButton({
  isSyncing,
  isSpinning,
  message,
  onSync,
  onTurnFinished,
}: SyncButtonProps) {
  return (
    <div className="relative">
      <NavRailItem
        variant="utility"
        icon={
          // animationiteration fires at the end of every full turn
          <span
            onAnimationIteration={onTurnFinished}
            className={
              isSpinning
                ? "block animate-spin motion-reduce:animate-none"
                : "block"
            }
          >
            <ArrowsClockwiseIcon size={22} weight="light" />
          </span>
        }
        label={isSyncing ? "Syncing…" : "Sync vault"}
        onClick={onSync}
      />
      {message !== null && (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={`absolute top-1/2 left-full z-30 ml-2 w-max max-w-64 -translate-y-1/2 glass-panel px-2.5 py-1.5 text-label ${TONE_COLORS[message.tone]}`}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}

export default SyncButton;
