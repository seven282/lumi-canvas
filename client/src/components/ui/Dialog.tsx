// Unified dialog shell: dimmed backdrop, bottom sheet on phones,
// centred on desktop. The panel itself is the caller's child
// (glass-panel + dialog-in, stopPropagation on click); clicking the
// backdrop closes.
import type { ReactNode } from "react";

export function DialogShell(props: {
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="backdrop-in absolute inset-0 z-50 flex items-end justify-center backdrop-blur-sm sm:items-center sm:p-6"
      style={{ background: "rgba(0,0,0,0.5)" }}
      onClick={props.onClose}
    >
      {props.children}
    </div>
  );
}
