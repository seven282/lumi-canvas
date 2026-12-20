// Side panel chrome shared by 属性 / 生成 / AI panels: they float
// over the canvas on desktop, bottom-sheet on phones, and appear
// only when their function is picked — never on selection.
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { IconButton } from "../ui";

export const SIDE_PANEL_CLS =
  "glass-panel absolute inset-x-0 bottom-0 z-panel flex max-h-[68%] flex-col r-t-xl sm:inset-x-auto sm:bottom-19 sm:right-4 sm:top-19 sm:max-h-none sm:w-85 sm:r-xl";

export function SidePanelHeader(props: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  onClose: () => void;
  closeLabel: string;
}) {
  return (
    <div className="flex items-center gap-2 border-b border-[var(--border)] px-3.5 py-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center r-sm bg-[var(--accent-soft)] text-[var(--accent)]">
        {props.icon}
      </span>
      <p className="min-w-0 flex-1 truncate text-sm font-medium" title={props.subtitle ? `${props.title} · ${props.subtitle}` : props.title}>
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
        <X size={17} />
      </IconButton>
    </div>
  );
}
