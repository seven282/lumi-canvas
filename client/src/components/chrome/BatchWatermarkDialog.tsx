// Batch watermark dialog （批量打水印): one mark for every selected picture, exported as a ZIP of PNGs. Opens only from
// the multi-select bar's 更多 menu; canvas originals are never changed.
import { useState } from "react";
import { ICON_SIZE } from "../../lib/tokens";
import { Stamp } from "lucide-react";
import { exportBatchWatermark, watermarkTargets } from "../../lib/batch-watermark";
import { WATERMARK_POSITIONS, type WatermarkPosition } from "../../lib/watermark";
import type { CanvasNode } from "../../lib/types";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Form";
import { DialogHeader, DialogPanel, DialogShell } from "../ui/Dialog";
import { Spinner } from "../ui/Feedback";
import { Input } from "../ui/Input";
import { Slider } from "../ui/Toggles";
import type { ShowNotice, VoidFn } from "../../lib/app-shared";

export function BatchWatermarkDialog(props: {
  targets: CanvasNode[];
  boardName: string;
  onClose: VoidFn;
  showNotice: ShowNotice;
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
      <DialogPanel compact scroll maxHeight="92%">
        <DialogHeader
          title={<>
            <Stamp size={ICON_SIZE.md} className="shrink-0 text-accent" />
            批量打水印
          </>}
          subtitle={`所选 ${props.targets.length} 张 · ${images.length} 张有图 · 打包 ZIP，原图不动`}
          onClose={props.onClose}
          closeLabel="关闭批量打水印"
        />
        <Input variant="compact" aria-label="批量水印文字" value={text} maxLength={40} onChange={(e) => setText(e.target.value)} placeholder="水印文字，如：小鹿 lumi · 样张" className="mt-3" />
        <div className="ui-chip-row" role="group" aria-label="批量水印位置">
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
        <label className="mt-3 flex items-center gap-2 text-xs text-dim">
          不透明度 {opacity}%
          <Slider min={10} max={90} step={5} value={opacity} label="批量水印不透明度" onChange={(v) => setOpacity(v)} />
        </label>
        <Button variant="primary" className="mt-4 w-full"
          aria-label={`给 ${images.length} 张图批量打水印并导出 ZIP`}
          disabled={busy || images.length === 0}
          onClick={() => void run()}
        >
          {busy ? <Spinner size={ICON_SIZE.sm} /> : <Stamp size={ICON_SIZE.sm} />}
          {busy ? "正在打水印…" : `导出 ${images.length} 张水印图 ZIP`}
        </Button>
      </DialogPanel>
    </DialogShell>
  );
}
