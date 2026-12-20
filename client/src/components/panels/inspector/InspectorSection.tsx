// Component engineering (v1.0.0): extracted verbatim from Inspector.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { ChevronDown } from "lucide-react";
import { type ReactNode } from "react";
import { RowButton } from "../../ui";

export function InspectorSection(props: {
  title: string;
  hint?: string;
  open: boolean;
  onToggle: () => void;
  id?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={props.id}
      aria-label={props.title}
      className="mt-1 scroll-mt-3 border-t border-[var(--border)]"
    >
      <RowButton
        aria-expanded={props.open}
        aria-label={`${props.open ? "收起" : "展开"}${props.title}`}
        onClick={props.onToggle}
        variant="bare" className="w-full py-2.5"
      >
        <span className="shrink-0 text-label font-semibold">{props.title}</span>
        {props.hint && (
          <span className="min-w-0 flex-1 truncate text-right text-caption text-[var(--dim)]" title={props.hint}>
            {props.hint}
          </span>
        )}
        <ChevronDown
          size={15}
          className="chevron-rotate shrink-0 text-[var(--dim)]"
        />
      </RowButton>
      {props.open && <div className="pb-3">{props.children}</div>}
    </section>
  );
}
