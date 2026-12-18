import type { MouseEvent, ReactNode } from "react";
import useEscapeKey from "../hooks/useEscapeKey";

type DialogScrimProps = {
  onClose: () => void;
  children: ReactNode;
};

// The dimmed background. A press on it or Esc closes the dialog
function DialogScrim({ onClose, children }: DialogScrimProps) {
  useEscapeKey(onClose);

  // mousedown, because a drag from the panel to here would fire click and close it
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
