// Side panel chrome shared by 属性 / 生成 / AI panels: they float
// over the canvas on desktop, bottom-sheet on phones, and appear
// only when their function is picked — never on selection.
import type { ReactNode } from "react";
import { ICON_SIZE } from "../../lib/tokens";
import { X } from "lucide-react";
import { IconButton } from "../ui/Button";

export const SIDE_PANEL_CLS =
  "chrome-side-panel glass-panel absolute inset-x-0 bottom-0 z-panel flex max-h-[68%] flex-col r-t-xl sm:inset-x-auto sm:max-h-none sm:w-85 sm:r-xl";

export function SidePanelHeader(props: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  onClose: () => void;
  closeLabel: string;
}) {
  return (
    <div className="flex items-center gap-2 border-b border-border px-3.5 py-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center r-sm bg-accent-soft text-accent">
        {props.icon}
      </span>
      <p className="min-w-0 flex-1 truncate text-sm font-medium" title={props.subtitle ? `${props.title} · ${props.subtitle}` : props.title}>
        {props.title}
        <span className="ui-hint-inline">
          {props.subtitle}
        </span>
      </p>
      <IconButton
        type="button"
        aria-label={props.closeLabel}
        onClick={props.onClose}
        variant="plain"
      >
        <X size={ICON_SIZE.md} />
      </IconButton>
    </div>
  );
}
