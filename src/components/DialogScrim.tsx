import type { MouseEvent, ReactNode } from "react";
import useEscapeKey from "../hooks/useEscapeKey";

type DialogScrimProps = {
  onClose: () => void;
  children: ReactNode;
};

// The dimmed window behind a dialog. A press on it or Esc closes the dialog
function DialogScrim({ onClose, children }: DialogScrimProps) {
  useEscapeKey(onClose);

  // mousedown, not click: a drag that starts in the panel and ends out here
  // fires its click on the scrim, and that must not close the dialog
  function handleMouseDown(event: MouseEvent) {
    if (event.target === event.currentTarget) onClose();
  }

  return (
    <div
      onMouseDown={handleMouseDown}
      className="fixed inset-0 z-50 flex items-center justify-center bg-scrim"
    >
      {children}
    </div>
  );
}

export default DialogScrim;
