// Batch compress dialog （批量压缩， v1.3.9): preset recipes or manual
// max-edge / format / quality for every selected picture, exported
// as one ZIP with the size saving reported. Opens only from the
// multi-select bar's 更多 menu; canvas originals are never changed.
import { useState } from "react";
import { Minimize2, X } from "lucide-react";
import {
  COMPRESS_MAX_EDGES,
  COMPRESS_PRESETS,
  compressTargets,
  exportBatchCompress,
  type CompressSettings,
} from "../../lib/batch-compress";
import { IMAGE_FORMATS, type ImageFormat } from "../../lib/image-format";
import type { CanvasNode } from "../../lib/types";
import { Chip, DialogShell, IconButton, Spinner } from "../ui";

export function BatchCompressDialog(props: {
  targets: CanvasNode[];
  boardName: string;
  onClose: () => void;
  showNotice: (text: string) => void;
}) {
  const images = compressTargets(props.targets);
  const [settings, setSettings] = useState<CompressSettings>(
    COMPRESS_PRESETS[0]?.settings ?? { maxEdge: 1600, format: "jpeg", quality: 82 },
  );
  const [busy, setBusy] = useState(false);
  const patch = (p: Partial<CompressSettings>) =>
    setSettings((prev) => ({ ...prev, ...p }));
  const run = async () => {
    setBusy(true);
    try {
      const message = await exportBatchCompress(
        props.targets,
        settings,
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
        aria-label="批量压缩"
        className="glass-panel dialog-in w-full max-w-md rounded-t-[24px] px-4 pb-safe-offset-4 pt-4 sm:rounded-[24px] sm:px-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <Minimize2 size={18} className="shrink-0 text-[var(--accent)]" />
              批量压缩
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--dim)]">
              所选 {props.targets.length} 张里有 {images.length} 张有图，
              同一套参数重编码打包 ZIP 并报体积变化，画布原图不动。
              JPEG 不保留透明（垫白底），透明图选 WebP/PNG。
            </p>
          </div>
          <IconButton type="button" aria-label="关闭批量压缩" onClick={props.onClose} variant="plain">
            <X size={18} />
          </IconButton>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="批量压缩预设">
          {COMPRESS_PRESETS.map((preset) => (
            <Chip
              key={preset.key}
              label={`${preset.label}（${preset.hint}）`}
              ariaLabel={`批量压缩预设 ${preset.label} ${preset.hint}`}
              pressed={
                settings.maxEdge === preset.settings.maxEdge &&
                settings.format === preset.settings.format &&
                settings.quality === preset.settings.quality
              }
              onClick={() => setSettings(preset.settings)}
            />
          ))}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="批量压缩长边上限">
          <span className="text-xs text-[var(--dim)]">长边</span>
          {COMPRESS_MAX_EDGES.map((edge) => (
            <Chip
              key={edge.label}
              label={edge.label}
              ariaLabel={`批量压缩长边 ${edge.label}`}
              pressed={settings.maxEdge === edge.value}
              onClick={() => patch({ maxEdge: edge.value })}
            />
          ))}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="批量压缩格式">
          <span className="text-xs text-[var(--dim)]">格式</span>
          {IMAGE_FORMATS.map((format) => (
            <Chip
              key={format.key}
              label={format.label}
              ariaLabel={`批量压缩格式 ${format.label}`}
              pressed={settings.format === format.key}
              onClick={() => patch({ format: format.key as ImageFormat })}
            />
          ))}
        </div>
        <label className="mt-3 flex items-center gap-2 text-xs text-[var(--dim)]">
          质量 {settings.quality}
          <input
            type="range"
            min={40}
            max={98}
            step={1}
            value={settings.quality}
            disabled={settings.format === "png"}
            aria-label="批量压缩质量"
            className="min-w-0 flex-1"
            onChange={(e) => patch({ quality: Number(e.target.value) })}
          />
        </label>
        <button
          type="button"
          aria-label={`给 ${images.length} 张图批量压缩并导出 ZIP`}
          disabled={busy || images.length === 0}
          onClick={() => void run()}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
        >
          {busy ? <Spinner size={15} /> : <Minimize2 size={15} />}
          {busy ? "正在压缩…" : `导出 ${images.length} 张压缩图 ZIP`}
        </button>
      </div>
    </DialogShell>
  );
}
