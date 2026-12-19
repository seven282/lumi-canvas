// Batch watermark dialog （批量打水印， v1.3.1): one mark for every
// selected picture, exported as a ZIP of PNGs. Opens only from the
// multi-select bar's 更多 menu; canvas originals are never changed.
import { useState } from "react";
import { Stamp, X } from "lucide-react";
import {
  exportBatchWatermark,
  watermarkTargets,
} from "../../lib/batch-watermark";
import {
  WATERMARK_POSITIONS,
  type WatermarkPosition,
} from "../../lib/watermark";
import type { CanvasNode } from "../../lib/types";
import { Chip, DialogShell, IconButton, Spinner } from "../ui";

export function BatchWatermarkDialog(props: {
  targets: CanvasNode[];
  boardName: string;
  onClose: () => void;
  showNotice: (text: string) => void;
}) {
  const images = watermarkTargets(props.targets);
  const [text, setText] = useState("");
  const [position, setPosition] = useState<WatermarkPosition>("bottom-right");
  const [opacity, setOpacity] = useState(45);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!text.trim()) {
      props.showNotice("先写水印文字，再批量导出");
      return;
    }
    setBusy(true);
    try {
      const message = await exportBatchWatermark(
        props.targets,
        { text, position, opacity },
        props.boardName,
        props.showNotice,
      );
      props.showNotice(message);
      if (!message.startsWith("已取消")) props.onClose();
    } finally {
      setBusy(false);
    }
  };
  return (
    <DialogShell onClose={props.onClose}>
      <div
        role="dialog"
        aria-label="批量打水印"
        className="glass-panel dialog-in w-full max-w-md rounded-t-[24px] px-4 pb-safe-offset-4 pt-4 sm:rounded-[24px] sm:px-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <Stamp size={18} className="shrink-0 text-[var(--accent)]" />
              批量打水印
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--dim)]">
              所选 {props.targets.length} 张里有 {images.length} 张有图，
              同一个水印烧进导出图打包 ZIP，画布原图不动。
            </p>
          </div>
          <IconButton type="button" aria-label="关闭批量打水印" onClick={props.onClose} variant="plain">
            <X size={18} />
          </IconButton>
        </div>
        <input
          aria-label="批量水印文字"
          value={text}
          maxLength={40}
          onChange={(e) => setText(e.target.value)}
          placeholder="水印文字，如：小鹿 lumi · 样张"
          className="mt-3 w-full rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2.5 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
        />
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="批量水印位置">
          {WATERMARK_POSITIONS.map((pos) => (
            <Chip
              key={pos.key}
              label={pos.label}
              ariaLabel={`批量水印位置 ${pos.label}`}
              pressed={position === pos.key}
              onClick={() => setPosition(pos.key)}
            />
          ))}
        </div>
        <label className="mt-3 flex items-center gap-2 text-xs text-[var(--dim)]">
          不透明度 {opacity}%
          <input
            type="range"
            min={10}
            max={90}
            step={5}
            value={opacity}
            aria-label="批量水印不透明度"
            className="min-w-0 flex-1"
            onChange={(e) => setOpacity(Number(e.target.value))}
          />
        </label>
        <button
          type="button"
          aria-label={`给 ${images.length} 张图批量打水印并导出 ZIP`}
          disabled={busy || images.length === 0}
          onClick={() => void run()}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
        >
          {busy ? <Spinner size={15} /> : <Stamp size={15} />}
          {busy ? "正在打水印…" : `导出 ${images.length} 张水印图 ZIP`}
        </button>
      </div>
    </DialogShell>
  );
}
