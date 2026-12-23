import { localeTag } from "../../lib/i18n"; import { staggerDelay } from "../../lib/motion";
import { ICON_SIZE } from "../../lib/tokens";
import { fetchRequired } from "../../lib/export-fetch";
import { type ApiResponse, api } from "../../api";
import { type BoardDiffNode, diffBoardStates } from "../../lib/reliability";
import { sanitizeFileBase } from "../../lib/primitives";
import { imageExt } from "../../lib/image-canvas";
import { KIND_META } from "../../lib/kind-meta";
import { summaryLines, tagsOf } from "../../lib/node-utils";
import { saveBlob, saveNoticeText } from "../../lib/save-file";
import type { CanvasNode, Kind } from "../../lib/types";
import { SafeImage } from "../canvas/SafeImage";
import { flipClassName } from "../../lib/card-flip";
import { Button, IconButton, ToggleChip } from "../ui/Button";
import { Badge, EmptyState, SkeletonRows } from "../ui/Feedback";
import { ScrollRow } from "../ui/ScrollRow";
import { useDialogKeyboard } from "../ui/Dialog";
import { Input } from "../ui/Input";
import { ChevronLeft, ChevronRight, Copy, Download, Eye, GitCompare, History, Maximize, ScissorsLineDashed, SquarePen, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { FIELDS } from "../../lib/fields";

export type SnapshotItem = ApiResponse<typeof api, "listSnapshots">["snapshots"][number];

export type SnapshotPreview = ApiResponse<typeof api, "getSnapshotPreview">;

export function HistoryPanel(props: {
  snapshots: SnapshotItem[];
  total?: number;
  loading: boolean;
  loadError?: boolean;
  onRetryLoad?: () => void;
  saving: boolean;
  restoring: boolean;
  onClose: () => void;
  onSaveManual: (name: string) => void;
  onRestore: (id: number) => void;
  onDelete: (id: number) => void;
  currentNodes: BoardDiffNode[];
  /** Read-only: preview/compare only, no save/restore/delete (v1.7.3 audit). */
  readOnly?: boolean;
}) {
  const [name, setName] = useState("");
  const [confirmRestoreId, setConfirmRestoreId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [preview, setPreview] = useState<SnapshotPreview | null>(null);
  const [previewBusy, setPreviewBusy] = useState<number | null>(null);
  const [previewError, setPreviewError] = useState("");
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [pairDiff, setPairDiff] = useState<{
    aName: string; bName: string;
    diff: ReturnType<typeof diffBoardStates>;
  } | null>(null);
  const loadPreview = async (id: number) => {
    setPreviewBusy(id);
    setPreviewError("");
    try {
      const data = await api.getSnapshotPreview({ id, limit: 2000 });
      setPreview(data);
      setPairDiff(null);
    } catch (e) {
      setPreviewError(e instanceof Error ? e.message : "版本预览没读出来");
    } finally {
      setPreviewBusy(null);
    }
  };
  const comparePair = async () => {
    const [aId, bId] = compareIds;
    if (aId == null || bId == null) return;
    setPreviewBusy(-1);
    setPreviewError("");
    try {
      const [a, b] = await Promise.all([api.getSnapshotPreview({ id: aId, limit: 2000 }), api.getSnapshotPreview({ id: bId, limit: 2000 }),]);
      const [older, newer] = a.snapshot.createdAt <= b.snapshot.createdAt ? [a, b] : [b, a];
      setPairDiff({
        aName: older.snapshot.name || "旧版本",
        bName: newer.snapshot.name || "新版本",
        diff: diffBoardStates(older.nodes, newer.nodes),
      });
      setPreview(null);
    } catch (e) {
      setPreviewError(e instanceof Error ? e.message : "版本对比没读出来");
    } finally {
      setPreviewBusy(null);
    }
  };
  const diffLines = (diff: ReturnType<typeof diffBoardStates>, labels: {
    added: string; removed: string;
  }) => (
    <div className="mt-2 space-y-1.5 text-label leading-relaxed">
      <p className="u-wrap15">
        <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs font-medium text-success">{labels.added} {diff.added.length}</span>
        <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-medium text-danger">{labels.removed} {diff.removed.length}</span>
        <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning">内容改动 {diff.changed.length}</span>
        <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-dim">仅移动/缩放 {diff.moved.length}</span>
        <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-dim">没变 {diff.unchanged}</span>
      </p>
      {diff.added.length > 0 && <p className="text-dim">{labels.added}：{diff.added.slice(0, 8).map((n) => n.title || KIND_META[n.kind as Kind]?.label || "卡").join("、")}{diff.added.length > 8 ? ` 等 ${diff.added.length} 张` : ""}</p>}
      {diff.removed.length > 0 && <p className="text-dim">{labels.removed}：{diff.removed.slice(0, 8).map((n) => n.title || KIND_META[n.kind as Kind]?.label || "卡").join("、")}{diff.removed.length > 8 ? ` 等 ${diff.removed.length} 张` : ""}</p>}
      {diff.changed.length > 0 && <p className="text-dim">改过内容：{diff.changed.slice(0, 8).map((c) => c.after.title || c.before.title || "卡").join("、")}{diff.changed.length > 8 ? ` 等 ${diff.changed.length} 张` : ""}</p>}
      {diff.added.length === 0 && diff.removed.length === 0 && diff.changed.length === 0 && diff.moved.length === 0 && (
        <p className="text-dim">两个状态完全一样。</p>
      )}
    </div>
  );
  const kindLabel = (k: SnapshotItem["kind"]) =>
    k === "manual" ? "手动版本" : k === "before-restore" ? "恢复前备份" : "自动快照";
  return (
    <aside
      aria-label="版本历史"
      className="chrome-content-top glass-panel list-in absolute inset-x-3 z-panel flex max-h-sheet-lg flex-col r-xl sm:inset-x-auto sm:right-4 sm:w-95"
    >
      <div className="u-row2 border-b border-border px-4 py-3">
        <History size={ICON_SIZE.md} className="text-accent" />
        <h2 className="flex-1 text-body font-semibold tracking-tight">
          版本历史
          {props.total != null && props.total > 0 && (
            <span className="ui-hint-inline">
              已显示 {props.snapshots.length} / 共 {props.total}
            </span>
          )}
        </h2>
        <IconButton
          aria-label="关闭版本历史"
          onClick={props.onClose}
          variant="plain" className="justify-center"
        >
          <X size={ICON_SIZE.md} />
        </IconButton>
      </div>
      {!props.readOnly && (
      <form
        className="flex gap-2 px-4 pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          props.onSaveManual(name.trim() || "手动保存的版本");
          setName("");
        }}
      >
        <Input variant="pill" aria-label="新版本名称" value={name} {...FIELDS.createSnapshot.name} onChange={(e) => setName(e.target.value)} placeholder="版本名，如：定稿前备份" className="u-mf pl-3.5" />
        <Button variant="primary" className="shrink-0"
          type="submit"
          disabled={props.saving}
        >
          {props.saving ? "保存中…" : "保存版本"}
        </Button>
      </form>
      )}
      {compareIds.length === 2 && (
        <div className="px-4 pt-2.5">
          <Button variant="primary" className="w-full"  aria-label="对比所选两个版本" disabled={previewBusy != null} loading={previewBusy === -1}
            onClick={() => void comparePair()}
            >
            <GitCompare size={ICON_SIZE.sm} /> {previewBusy === -1 ? "对比中…" : "对比所选两个版本"}
          </Button>
        </div>
      )}
      {previewError && <p className="px-4 pt-2 text-label text-danger">{previewError}</p>}
      {(preview || pairDiff) && (
        <div aria-label="版本对比结果" className="mx-3 mt-2.5 max-h-sheet-xs shrink-0 overflow-y-auto scroll-fade-y u-card2 p-3">
          {pairDiff ? (
            <>
              <p className="ui-panel-title">
                <GitCompare size={ICON_SIZE.sm} className="text-accent" />
                「{pairDiff.aName}」→「{pairDiff.bName}」
              </p>
              {diffLines(pairDiff.diff, { added: "新增", removed: "删除" })}
            </>
          ) : preview ? (
            <>
              <p className="ui-panel-title">
                <Eye size={ICON_SIZE.sm} className="text-accent" />
                预览「{preview.snapshot.name || kindLabel(preview.snapshot.kind)}」
                <span className="text-xs font-normal text-dim">{preview.nodes.length} 张卡 · {preview.edgeCount} 条连线</span>
              </p>
              {preview.nodes.some((n) => (n.thumbUrl || n.imageUrl) && n.kind !== "audio" && n.kind !== "lottie") && (
                <ScrollRow label="该版本图片预览" regionLabel="该版本图片预览" className="mt-2" contentClassName="gap-1.5 pb-1">
                  {preview.nodes.filter((n) => (n.thumbUrl || n.imageUrl) && n.kind !== "audio" && n.kind !== "lottie").slice(0, 24).map((n) => (
                    <img key={n.id} src={n.thumbUrl ?? n.imageUrl ?? ""} alt={n.title || "版本图片"}
                      loading="lazy" decoding="async"
                      className="h-14 w-14 shrink-0 rounded-xl bg-surface object-cover" />
                  ))}
                </ScrollRow>
              )}
              <p className="mt-1 text-xs font-medium text-dim">和当前画布对比（恢复到这个版本会发生）：</p>
              {diffLines(diffBoardStates(preview.nodes, props.currentNodes), {
                added: "恢复后消失（当前新增）", removed: "恢复后回来",
              })}
              {!props.readOnly && (
              <Button variant="primary" className="mt-2.5 w-full"  aria-label={`恢复到预览的版本 ${preview.snapshot.name || preview.snapshot.id}`}
                disabled={props.restoring}
                onClick={() => props.onRestore(preview.snapshot.id)}
                >
                {props.restoring ? "恢复中…" : "恢复到这个版本（先自动备份当前）"}
              </Button>
              )}
            </>
          ) : null}
          <Button variant="surface" size="sm" className="mt-1.5 w-full text-dim"  aria-label="关闭版本对比结果"
            onClick={() => { setPreview(null); setPairDiff(null); }}
            >
            关闭对比
          </Button>
        </div>
      )}
      <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {props.loading && <SkeletonRows rows={3} label="读取版本中" />}
        {!props.loading && props.loadError && (
          <EmptyState compact title="版本没读出来" hint="版本还在。" actionLabel="重新读取" actionAriaLabel="重新读取版本历史" onAction={props.onRetryLoad} />
        )}
        {!props.loading && !props.loadError && props.snapshots.length === 0 && (
          <EmptyState compact title="还没有版本" />
        )}
        {props.snapshots.map((snap, i) => (
          <div
            key={snap.id}
            className="stagger-in rounded-card px-2.5 py-2.5 hover:bg-surface-2"
            style={{ animationDelay: staggerDelay(Math.min(i * 0.5, 3.5)) }}
          >
            <div className="u-row2">
              <Badge tone={snap.kind === "manual" ? "accent" : "neutral"} className="shrink-0">{kindLabel(snap.kind)}</Badge>
              <span className="u-mf truncate text-sm font-medium" title={snap.name || kindLabel(snap.kind)} data-tooltip-text={snap.name || kindLabel(snap.kind)} data-i18n-ignore={snap.name ? true : undefined}>
                {snap.name || kindLabel(snap.kind)}
              </span>
            </div>
            <p className="mt-1 u-xs-dim">
              {new Date(snap.createdAt).toLocaleString(localeTag(), { hour12: false, })}{" "}
              · {snap.nodeCount} 张卡 · {snap.edgeCount} 条连线
            </p>
            <div className="mt-2 flex gap-1.5">
              <Button variant="surface" size="sm" className="gap-1"
                aria-label={`预览对比版本 ${snap.name || snap.id}`}
                loading={previewBusy === snap.id}
                disabled={previewBusy != null}
                onClick={() => void loadPreview(snap.id)}
              >
                <Eye size={ICON_SIZE.xs} />
                预览对比
              </Button>
              <ToggleChip
                aria-label={`${compareIds.includes(snap.id) ? "取消选入" : "选入"}版本对比 ${snap.name || snap.id}`}
                aria-pressed={compareIds.includes(snap.id)}
                onClick={() => setCompareIds((prev) =>
                  prev.includes(snap.id) ? prev.filter((x) => x !== snap.id) : [...prev.slice(-1), snap.id],
                )}
                active={compareIds.includes(snap.id)} tone="selection" inactive="surface" size="xs" className="py-1.5 text-xs"
              >
                {compareIds.includes(snap.id) ? "已选入对比" : "选入对比"}
              </ToggleChip>
            </div>
            {!props.readOnly && (
            <div className="mt-1.5 flex gap-2">
              {confirmRestoreId === snap.id ? (
                <Button variant="primary" size="sm" className="flex-1"
                  aria-label={`确认恢复到版本 ${snap.name || snap.id}`}
                  disabled={props.restoring}
                  onClick={() => {
                    props.onRestore(snap.id);
                    setConfirmRestoreId(null);
                  }}
                >
                  {props.restoring ? "恢复中…" : "确认恢复（先自动备份）"}
                </Button>
              ) : (
                <Button variant="surface" size="sm" className="flex-1"
                  aria-label={`恢复到版本 ${snap.name || snap.id}`}
                  onClick={() => setConfirmRestoreId(snap.id)}
                >
                  恢复到这个版本
                </Button>
              )}
              {confirmDeleteId === snap.id ? (
                <Button variant="danger" size="sm"
                  aria-label={`确认删除版本 ${snap.name || snap.id}`}
                  onClick={() => {
                    props.onDelete(snap.id);
                    setConfirmDeleteId(null);
                  }}
                >
                  确认删
                </Button>
              ) : (
                <IconButton
                  aria-label={`删除版本 ${snap.name || snap.id}`}
                  onClick={() => setConfirmDeleteId(snap.id)}
                  variant="danger" size={32} className="justify-center text-danger hover:bg-surface"
                >
                  <Trash2 size={ICON_SIZE.sm} />
                </IconButton>
              )}
            </div>
            )}
          </div>
        ))}
      </div>
    </aside>
  );
}

export function ImagePreview(props: {
  nodes: CanvasNode[];
  currentId: number;
  onSelect: (id: number) => void;
  onClose: () => void;
  onCopy: (n: CanvasNode) => void;
  onFocus: (n: CanvasNode) => void;
  onEdit?: (n: CanvasNode) => void;
  onExportPng?: (n: CanvasNode) => void;
  onNotice?: (text: string) => void;
}) {
  const sorted = [...props.nodes].sort((a, b) => a.y - b.y || a.x - b.x || a.z - b.z,);
  const index = Math.max(0, sorted.findIndex((n) => n.id === props.currentId),);
  const node = sorted[index] ?? null;
  const step = useCallback(
    (delta: number) => {
      if (sorted.length === 0) return;
      const next = sorted[(index + delta + sorted.length) % sorted.length];
      if (next) props.onSelect(next.id);
    },
    [index, sorted.length, props.onSelect],
  );
  const dialogRef = useDialogKeyboard(props.onClose, { enabled: !!node });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);
  if (!node) return null;
  const promptText =
    node.data.prompt || node.data.caption || summaryLines(node).join("\n");
  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`图片预览：${node.title || "未命名"}`}
      className="backdrop-in absolute inset-0 z-dialog flex flex-col bg-stage-overlay dialog-backdrop backdrop-blur-sm"
      onClick={props.onClose}
    >
      <div
        className="u-row2 px-4 pb-2 pt-safe-offset-3 text-on-solid"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="u-mf">
          <p className="truncate text-body font-semibold tracking-tight" title={node.title || "未命名"} data-tooltip-text={node.title || "未命名"} data-i18n-ignore={node.title ? true : undefined}>
            {node.title || "未命名"}
          </p>
          <p className="text-xs text-on-solid-dim">
            {KIND_META[node.kind].label} · {index + 1} / {sorted.length}
            {tagsOf(node).length > 0 ? ` · ${tagsOf(node).join(" ")}` : ""}
          </p>
        </div>
        <Button
          aria-label="复制这张卡的提示词"
          onClick={() => props.onCopy(node)}
          variant="overlay" size="md" className="gap-1 py-2 text-sm"
        >
          <Copy size={ICON_SIZE.sm} /> <span className="hidden sm:inline">复制提示词</span>
        </Button>
        {props.onEdit && (
          <Button
            aria-label="编辑这张图片"
            onClick={() => props.onEdit?.(node)}
            variant="overlay" size="md" className="gap-1 py-2 text-sm"
          >
            <SquarePen size={ICON_SIZE.sm} /> 编辑
          </Button>
        )}
        {props.onExportPng && (
          <Button variant="primary" className="gap-1 hover:opacity-90"
            aria-label="导出这张图片为 PNG"
            onClick={() => props.onExportPng?.(node)}
          >
            <ScissorsLineDashed size={ICON_SIZE.sm} /> 导出 PNG
          </Button>
        )}
        <Button
          aria-label="在画布上定位这张卡"
          onClick={() => props.onFocus(node)}
          variant="overlay" size="md" className="hidden sm:flex gap-1 py-2 text-sm"
        >
          <Maximize size={ICON_SIZE.sm} /> 定位
        </Button>
        <IconButton
          aria-label="下载这张图片"
          onClick={() => {
            void (async () => {
              try {
                const res = await fetchRequired(node.imageUrl ?? "");
                if (!res.ok) throw new Error("fetch failed");
                const blob = await res.blob();
                const ext = imageExt(
                  res.headers.get("content-type") ?? "",
                  node.imageUrl ?? "",
                );
                const result = await saveBlob(
                  blob,
                  `${sanitizeFileBase(node.title || "图片", "图片")}.${ext}`,
                );
                props.onNotice?.(saveNoticeText(result));
              } catch {
                props.onNotice?.("下载这张图片失败，请再试一次");
              }
            })();
          }}
          variant="overlay" size={40} className="justify-center"
        >
          <Download size={ICON_SIZE.md} />
        </IconButton>
        <IconButton
          aria-label="关闭图片预览"
          onClick={props.onClose}
          variant="overlay" size={40} className="justify-center"
        >
          <X size={ICON_SIZE.md} />
        </IconButton>
      </div>
      <div
        className="relative flex min-h-0 flex-1 u-cc px-2 pb-2 sm:px-16"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Preview matches the canvas: a flipped card previews flipped. */}
        <div className={`flex max-h-full max-w-full ${flipClassName(node.data)}`}>
        <SafeImage
          priority
          src={node.imageUrl ?? ""}
          placeholderSrc={node.thumbUrl ?? undefined}
          alt={`${node.title || KIND_META[node.kind].label}大图预览`}
          className="dialog-in max-h-full max-w-full rounded-card object-contain shadow-2xl"
        />
        </div>
        {sorted.length > 1 && (
          <>
            <IconButton
              aria-label="上一张图片"
              onClick={() => step(-1)}
              variant="overlay" size={44} className="center-y absolute left-2 top-1/2 justify-center sm:left-4"
            >
              <ChevronLeft size={ICON_SIZE.lg} />
            </IconButton>
            <IconButton
              aria-label="下一张图片"
              onClick={() => step(1)}
              variant="overlay" size={44} className="center-y absolute right-2 top-1/2 justify-center sm:right-4"
            >
              <ChevronRight size={ICON_SIZE.lg} />
            </IconButton>
          </>
        )}
      </div>
      {promptText.trim() && (
        <div className="mx-auto w-full max-w-3xl px-4 pb-safe-offset-4" onClick={(e) => e.stopPropagation()} >
          <p className="max-h-24 overflow-y-auto scroll-fade-y whitespace-pre-wrap break-words rounded-card bg-solid-fill p-3 text-label leading-relaxed text-on-solid">
            {promptText}
          </p>
        </div>
      )}
    </div>
  );
}

// image editor / trash-activity-backup panel ----
