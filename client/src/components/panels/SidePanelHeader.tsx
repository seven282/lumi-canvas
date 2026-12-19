// Side panel chrome shared by 属性 / 生成 / AI panels: they float
// over the canvas on desktop, bottom-sheet on phones, and appear
// only when their function is picked — never on selection.
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { IconButton } from "../ui";

export const SIDE_PANEL_CLS =
  "glass-panel absolute inset-x-0 bottom-0 z-40 flex max-h-[68%] flex-col rounded-t-[24px] sm:inset-x-auto sm:bottom-[76px] sm:right-4 sm:top-[76px] sm:max-h-none sm:w-[340px] sm:rounded-[24px]";

export function SidePanelHeader(props: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  onClose: () => void;
  closeLabel: string;
}) {
  return (
    <div className="flex items-center gap-2 border-b border-[var(--border)] px-3.5 py-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent)]">
        {props.icon}
      </span>
      <p className="min-w-0 flex-1 truncate text-sm font-medium">
        {props.title}
        <span className="ml-2 text-xs font-normal text-[var(--dim)]">
          {props.subtitle}
        </span>
      </p>
      <IconButton
        type="button"
        aria-label={props.closeLabel}
        onClick={props.onClose}
        variant="plain"
      >
        <X size={18} />
      </IconButton>
    </div>
  );
}
