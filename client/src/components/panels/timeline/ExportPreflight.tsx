// Export preflight dialog (v1.6.67): per-shot source list and
// three explicit modes before any merge runs. 真视频 mode is
// blocked while a shot lacks a real clip; the blocker row
// locates that shot. An existing final film downloads from
// this same entry — no duplicate export button elsewhere.
import { createPortal } from "react-dom";
import { ICON_SIZE } from "../../../lib/tokens";
import { Download, Film, Image as ImageIcon, TriangleAlert } from "lucide-react";
import { Button, ToggleChip } from "../../ui/Button";
import { DialogHeader, DialogPanel, DialogShell } from "../../ui/Dialog";
import { ProgressBar } from "../../ui/Feedback";
import { formatTimecode } from "../../../lib/video";
import {
  EXPORT_MODE_LABEL, type ExportMode, type Preflight,
} from "../../../lib/export-preflight";

export function ExportPreflight(props: {
  preflight: Preflight;
  mode: ExportMode;
  exporting: boolean;
  progress: number;
  finalTitle: string | null;
  onMode: (mode: ExportMode) => void;
  onExport: () => void;
  onCancelExport: () => void;
  onDownloadFinal: () => void;
  onLocate: (shotId: number) => void;
  onClose: () => void;
}) {
  const { preflight: pf, mode } = props;
  const can = pf.canExport(mode) && !props.exporting;
  return createPortal(
    <div className="fixed inset-0 z-dialog">
      <DialogShell onClose={props.onClose}>
        <DialogPanel label="导出预检" scroll maxHeight="92%">
          <DialogHeader title="导出预检"
            subtitle={`真视频 ${pf.video} · 图片动画 ${pf.image}` +
              (pf.missing > 0 ? ` · 缺失 ${pf.missing}` : "") +
              ` · 共 ${formatTimecode(pf.totalSec)}`}
            onClose={props.onClose} closeLabel="关闭导出预检" />
          <div className="mt-3 grid grid-cols-3 gap-1" role="group" aria-label="导出模式">
            {(Object.keys(EXPORT_MODE_LABEL) as ExportMode[]).map((m) => (
              <ToggleChip key={m} active={mode === m} size="xs"
                aria-label={`导出模式：${EXPORT_MODE_LABEL[m]}`}
                aria-pressed={mode === m}
                className="min-w-0 truncate px-1"
                title={EXPORT_MODE_LABEL[m]}
                onClick={() => props.onMode(m)}>
                {EXPORT_MODE_LABEL[m]}
              </ToggleChip>
            ))}
          </div>
          {mode === "video" && pf.blockers.length > 0 && (
            <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-danger"
              role="alert">
              <TriangleAlert size={14} className="mt-0.5 shrink-0" />
              真视频成片缺 {pf.blockers.length} 镜，补齐逐镜视频后才能导出；
              点下方镜头可定位。
            </p>
          )}
          {mode === "mixed" && pf.image > 0 && (
            <p className="mt-2 text-xs leading-relaxed text-dim">
              混合导出：{pf.image} 镜用图片动画兜底，已在清单逐镜标明。
            </p>
          )}
          {mode === "image" && (
            <p className="mt-2 text-xs leading-relaxed text-dim">
              图片动画预览：全部镜头用首帧图片动画，不用真视频。
            </p>
          )}
          <div className="mt-3 space-y-1.5">
            {pf.rows.map((row, i) => {
              const use = mode === "image"
                ? (row.media.poster ? "image" : "missing") : row.use;
              return (
                <div key={row.shotId}
                  className="flex items-center gap-2 rounded-card bg-surface-2 px-3 py-2">
                  {use === "video"
                    ? <Film size={ICON_SIZE.sm} className="shrink-0 text-success" />
                    : <ImageIcon size={ICON_SIZE.sm} className={`shrink-0 ${
                        use === "missing" ? "text-danger" : "text-dim"}`} />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium" data-i18n-ignore
                      title={row.title || "未命名镜头"}>
                      镜 {String(i + 1).padStart(2, "0")} · {row.title || "未命名镜头"}
                    </p>
                    <p className="text-xs tabular-nums text-dim">
                      {use === "video" ? "真视频"
                        : use === "image" ? "图片动画" : "缺失"}
                      {` · ${row.media.label} · ${row.media.durationSec} 秒`}
                      {row.resolution ? ` · ${row.resolution}` : ""}
                    </p>
                  </div>
                  {use !== "video" && mode === "video" && (
                    <Button variant="ghost" size="sm" className="shrink-0"
                      aria-label={`定位缺失真视频的镜头：${row.title || "未命名镜头"}`}
                      onClick={() => props.onLocate(row.shotId)}>
                      定位
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
          {props.exporting && (
            <div className="mt-4" aria-label="导出进度">
              <ProgressBar pct={props.progress} label="导出进度" />
              <p className="mt-1.5 text-xs tabular-nums text-dim">
                {EXPORT_MODE_LABEL[mode]}导出中 {props.progress}%
              </p>
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {props.finalTitle && !props.exporting && (
              <Button variant="ghost"
                aria-label={`下载已有成片：${props.finalTitle}`}
                onClick={props.onDownloadFinal}>
                <Download size={14} /> 下载成片
              </Button>
            )}
            {props.exporting ? (
              <Button variant="ghost" aria-label="取消导出"
                onClick={props.onCancelExport}>
                取消导出
              </Button>
            ) : (
              <Button variant="primary" disabled={!can}
                aria-label={props.finalTitle
                  ? `重新合并导出：${EXPORT_MODE_LABEL[mode]}`
                  : `开始导出：${EXPORT_MODE_LABEL[mode]}`}
                onClick={props.onExport}>
                {props.finalTitle ? "重新合并" : "开始导出"}
              </Button>
            )}
          </div>
        </DialogPanel>
      </DialogShell>
    </div>,
    document.body,
  );
}
