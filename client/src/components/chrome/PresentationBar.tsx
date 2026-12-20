// Presentation mode bar （画布演示模式， v1.2.9): chrome hides, this
// bottom bar walks the board card by card. Arrow keys / space step,
// Esc exits; touch targets stay thumb-sized on phones.
import { useEffect } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import {
presentationLabel,
presentationProgress,
} from "../../lib/presentation";
import { IconButton } from "../ui";

export function PresentationBar(props: {
  index: number;
  total: number;
  title: string;
  onStep: (delta: number) => void;
  onExit: () => void;
}) {
  const { onStep, onExit } = props;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onExit();
      else if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        onStep(1);
      } else if (e.key === "ArrowLeft") onStep(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onStep, onExit]);
  return (
    <div
      role="toolbar"
      aria-label="演示模式"
      className="glass-panel banner-in absolute inset-x-3 bottom-safe-offset-4 z-40 mx-auto flex max-w-[560px] items-center gap-2 rounded-full px-2 py-1.5 sm:bottom-6"
    >
      <IconButton
        aria-label="上一张"
        onClick={() => onStep(-1)}
        variant="plain" size={40} className="shrink-0 justify-center"
      >
        <ChevronLeft size={19} />
      </IconButton>
      <div className="min-w-0 flex-1">
        <p className="truncate text-center text-[13px] font-semibold">
          {props.title || "未命名"}
        </p>
        <div
          className="mx-auto mt-1 h-1 max-w-[220px] overflow-hidden rounded-full bg-[var(--surface-2)]"
          aria-hidden="true"
        >
          <div
            className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-300"
            style={{
              width: `${presentationProgress(props.index, props.total) * 100}%`,
            }}
          />
        </div>
        <p className="pt-0.5 text-center text-[11px] tabular-nums text-[var(--dim)]">
          {presentationLabel(props.index, props.total)} · 方向键翻页 · Esc 退出
        </p>
      </div>
      <IconButton
        aria-label="下一张"
        onClick={() => onStep(1)}
        variant="plain" size={40} className="shrink-0 justify-center"
      >
        <ChevronRight size={19} />
      </IconButton>
      <IconButton
        aria-label="退出演示模式"
        onClick={onExit}
        variant="plain" size={40} className="shrink-0 justify-center"
      >
        <X size={17} />
      </IconButton>
    </div>
  );
}
