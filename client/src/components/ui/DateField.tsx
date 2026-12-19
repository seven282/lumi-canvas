// DateField (v1.4.9 UI round): the one date control for board
// rows. An empty native <input type="date"> shows the browser's
// raw "yyyy-mm-dd" placeholder, which reads as unfinished UI in
// every row (kanban / gantt / calendar screenshots). Here the
// resting state is a quiet chip — 「设日期」 when empty, a short
// 「12月19日」 label when set, with a clear button — and the
// native picker only appears while editing, so the platform
// calendar still does the picking on phone and desktop alike.
import { CalendarDays, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { dateChipLabel, normalizeDue } from "../../lib/card-due";

export function DateField(props: {
  /** "YYYY-MM-DD" or "" for unset. */
  value: string;
  ariaLabel: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const value = normalizeDue(props.value);

  // Open the platform picker as soon as the input mounts; older
  // WebViews without showPicker just focus the field instead.
  useEffect(() => {
    if (!editing) return;
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    try {
      el.showPicker?.();
    } catch {
      // Picker refused (no user gesture chain) — the focused
      // input still accepts typing / tapping.
    }
  }, [editing]);

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="date"
        aria-label={props.ariaLabel}
        className={`w-[132px] shrink-0 rounded-lg bg-[var(--surface-2)] px-1.5 py-1 text-xs outline-none ${props.className ?? ""}`}
        value={value}
        onChange={(e) => {
          props.onChange(e.target.value);
          if (e.target.value) setEditing(false);
        }}
        onBlur={() => setEditing(false)}
      />
    );
  }
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full bg-[var(--surface-2)] p-0.5 ${props.className ?? ""}`}
    >
      <button
        type="button"
        aria-label={props.ariaLabel}
        onClick={() => setEditing(true)}
        className="flex min-h-0 items-center gap-1 rounded-full px-1.5 py-1 text-xs font-medium text-[var(--dim)]"
      >
        <CalendarDays size={13} aria-hidden="true" />
        {value ? dateChipLabel(value) : "设日期"}
      </button>
      {value && (
        <button
          type="button"
          aria-label="清除日期"
          onClick={() => props.onChange("")}
          className="flex h-5 min-h-0 w-5 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--border)] hover:text-[var(--text)]"
        >
          <X size={11} />
        </button>
      )}
    </span>
  );
}
