// Batch compress dialog （批量压缩): preset recipes or manual
import { useRef, useState } from "react";
import { ICON_SIZE } from "../../lib/tokens";
import { Minimize2 } from "lucide-react";
import { COMPRESS_MAX_EDGES, COMPRESS_PRESETS, compressTargets, exportBatchCompress, type CompressSettings } from "../../lib/batch-compress";
import { IMAGE_FORMATS, imageFormatOf } from "../../lib/image-format";
import type { CanvasNode } from "../../lib/types";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Form";
import { DialogHeader, DialogPanel, DialogShell } from "../ui/Dialog";
import { Spinner } from "../ui/Feedback";
import { Slider } from "../ui/Toggles";
import type { ShowNotice, VoidFn } from "../../lib/app-shared";

export function BatchCompressDialog(props: {
  targets: CanvasNode[];
  boardName: string;
  onClose: VoidFn;
  showNotice: ShowNotice;
}) {
  const images = compressTargets(props.targets);
  const [settings, setSettings] = useState<CompressSettings>(
    COMPRESS_PRESETS[0]?.settings ?? { maxEdge: 1600, format: "jpeg", quality: 82 },
  );
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const patch = (p: Partial<CompressSettings>) =>
    setSettings((prev) => ({ ...prev, ...p }));
  const run = async () => {
    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const message = await exportBatchCompress(
        props.targets,
        settings,
        props.boardName,
        props.showNotice,
        controller.signal,
      );
      props.showNotice(message);
      if (!message.startsWith("已取消")) props.onClose();
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  };
  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel compact scroll maxHeight="92%">
        <DialogHeader
          title={<>
            <Minimize2 size={ICON_SIZE.md} className="shrink-0 text-accent" />
            批量压缩
          </>}
          subtitle={`所选 ${props.targets.length} 张 · ${images.length} 张有图 · 打包 ZIP，原图不动`}
          onClose={props.onClose}
          closeLabel="关闭批量压缩"
        />
        <p className="mt-1 text-xs text-dim">JPEG 不保留透明（垫白底），透明图选 WebP/PNG。</p>
        <div className="ui-chip-row-lg" role="group" aria-label="批量压缩预设">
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
        <div className="ui-chip-row" role="group" aria-label="批量压缩长边上限">
          <span className="text-xs text-dim">长边</span>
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
        <div className="ui-chip-row" role="group" aria-label="批量压缩格式">
          <span className="text-xs text-dim">格式</span>
          {IMAGE_FORMATS.map((format) => (
            <Chip
              key={format.key}
              label={format.label}
              ariaLabel={`批量压缩格式 ${format.label}`}
              pressed={settings.format === format.key}
              onClick={() => patch({ format: imageFormatOf(format.key) })}
            />
          ))}
        </div>
        <label className="mt-3 flex items-center gap-2 text-xs text-dim">
          质量 {settings.quality}
          <Slider min={40} max={98} step={1} value={settings.quality} disabled={settings.format === "png"} label="批量压缩质量" onChange={(v) => patch({ quality: v })} />
        </label>
        <Button variant="primary" className="mt-4 w-full"
          aria-label={`给 ${images.length} 张图批量压缩并导出 ZIP`}
          disabled={busy || images.length === 0}
          onClick={() => void run()}
        >
          {busy ? <Spinner size={ICON_SIZE.sm} /> : <Minimize2 size={ICON_SIZE.sm} />}
          {busy ? "正在压缩…" : `导出 ${images.length} 张压缩图 ZIP`}
        </Button>
        {busy && (
          <Button variant="ghost" className="mt-2 w-full"
            aria-label="取消批量压缩"
            onClick={() => abortRef.current?.abort()}
          >
            取消压缩
          </Button>
        )}
      </DialogPanel>
    </DialogShell>
  );
}
