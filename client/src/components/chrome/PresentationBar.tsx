// Presentation mode bar （画布演示模式， v1.2.9): chrome hides, this
// bottom bar walks the board card by card. Arrow keys / space step,
// Esc exits; touch targets stay thumb-sized on phones.
import { memo } from "react";
import { ICON_SIZE } from "../../lib/tokens";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { useEffect } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import {
presentationLabel,
presentationProgress,
} from "../../lib/presentation";
import { IconButton } from "../ui/Button";
import { ProgressBar } from "../ui/Feedback";

export const PresentationBar = memo(function PresentationBar(props: {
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
      className="chrome-presentation glass-panel banner-in absolute inset-x-3 z-panel mx-auto flex max-w-140 items-center gap-2 rounded-full px-2 py-1.5"
    >
      <IconButton
        aria-label="上一张"
        onClick={() => onStep(-1)}
        variant="plain" size={40} className="shrink-0 justify-center"
      >
        <ChevronLeft size={ICON_SIZE.md} />
      </IconButton>
      <div className="min-w-0 flex-1">
        <p className="truncate text-center text-label font-semibold" title={props.title || "未命名"} data-i18n-ignore={props.title ? true : undefined}>
          {props.title || "未命名"}
        </p>
        <ProgressBar pct={presentationProgress(props.index, props.total) * 100} label="演示进度" className="mx-auto mt-1 max-w-55" />
        <p className="pt-0.5 text-center text-xs tabular-nums text-dim">
          {presentationLabel(props.index, props.total)} · 方向键翻页 · Esc 退出
        </p>
      </div>
      <IconButton
        aria-label="下一张"
        onClick={() => onStep(1)}
        variant="plain" size={40} className="shrink-0 justify-center"
      >
        <ChevronRight size={ICON_SIZE.md} />
      </IconButton>
      <IconButton
        aria-label="退出演示模式"
        onClick={onExit}
        variant="plain" size={40} className="shrink-0 justify-center"
      >
        <X size={ICON_SIZE.md} />
      </IconButton>
    </div>
  );
}, chromePropsEqual);
