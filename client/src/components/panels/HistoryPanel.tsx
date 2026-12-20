// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { type ApiResponse, api } from "../../api";
import { type BoardDiffNode, diffBoardStates, sanitizeFileBase } from "../../lib/core";
import { imageExt } from "../../lib/image-canvas";
import { KIND_META } from "../../lib/kind-meta";
import { summaryLines, tagsOf } from "../../lib/node-utils";
import { saveBlob, saveNoticeText } from "../../lib/save-file";
import { type CanvasNode, type Kind } from "../../lib/types";
import { SafeImage } from "../canvas/SafeImage";
import { Button, ScrollRow, Spinner, useDialogKeyboard } from "../ui";
import { ChevronLeft, ChevronRight, Copy, Download, Eye, GitCompare, History, Maximize, ScissorsLineDashed, SquarePen, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { FIELDS } from "../../lib/fields";

export type SnapshotItem = ApiResponse<typeof api, "listSnapshots">["snapshots"][number];

export type SnapshotPreview = ApiResponse<typeof api, "getSnapshotPreview">;

export function HistoryPanel(props: {
  snapshots: SnapshotItem[];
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
      const data = await api.getSnapshotPreview({ id });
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
      const [a, b] = await Promise.all([
        api.getSnapshotPreview({ id: aId }),
        api.getSnapshotPreview({ id: bId }),
      ]);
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
    <div className="mt-2 space-y-1.5 text-[13px] leading-relaxed">
      <p className="flex flex-wrap gap-1.5">
        <span className="rounded-full bg-[var(--success-soft)] px-2 py-0.5 text-xs font-medium text-[var(--success)]">{labels.added} {diff.added.length}</span>
        <span className="rounded-full bg-[var(--danger-soft)] px-2 py-0.5 text-xs font-medium text-[var(--danger)]">{labels.removed} {diff.removed.length}</span>
        <span className="rounded-full bg-[var(--warning-soft)] px-2 py-0.5 text-xs font-medium text-[var(--warning)]">内容改动 {diff.changed.length}</span>
        <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-xs font-medium text-[var(--dim)]">仅移动/缩放 {diff.moved.length}</span>
        <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-xs font-medium text-[var(--dim)]">没变 {diff.unchanged}</span>
      </p>
      {diff.added.length > 0 && <p className="text-[var(--dim)]">{labels.added}：{diff.added.slice(0, 8).map((n) => n.title || KIND_META[n.kind as Kind]?.label || "卡").join("、")}{diff.added.length > 8 ? ` 等 ${diff.added.length} 张` : ""}</p>}
      {diff.removed.length > 0 && <p className="text-[var(--dim)]">{labels.removed}：{diff.removed.slice(0, 8).map((n) => n.title || KIND_META[n.kind as Kind]?.label || "卡").join("、")}{diff.removed.length > 8 ? ` 等 ${diff.removed.length} 张` : ""}</p>}
      {diff.changed.length > 0 && <p className="text-[var(--dim)]">改过内容：{diff.changed.slice(0, 8).map((c) => c.after.title || c.before.title || "卡").join("、")}{diff.changed.length > 8 ? ` 等 ${diff.changed.length} 张` : ""}</p>}
      {diff.added.length === 0 && diff.removed.length === 0 && diff.changed.length === 0 && diff.moved.length === 0 && (
        <p className="text-[var(--dim)]">两个状态完全一样。</p>
      )}
    </div>
  );
  const kindLabel = (k: SnapshotItem["kind"]) =>
    k === "manual" ? "手动版本" : k === "before-restore" ? "恢复前备份" : "自动快照";
  return (
    <aside
      aria-label="版本历史"
      className="glass-panel list-in absolute inset-x-3 top-[72px] z-40 flex max-h-[80%] flex-col r-xl sm:inset-x-auto sm:right-4 sm:top-[72px] sm:w-[380px]"
    >
      <div className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-3">
        <History size={17} className="text-[var(--accent)]" />
        <h2 className="flex-1 text-[15px] font-semibold tracking-tight">
          版本历史
        </h2>
        <button
          type="button"
          aria-label="关闭版本历史"
          onClick={props.onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--surface-2)]"
        >
          <X size={17} />
        </button>
      </div>
      <form
        className="flex gap-2 px-4 pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          props.onSaveManual(name.trim() || "手动保存的版本");
          setName("");
        }}
      >
        <input
          aria-label="新版本名称"
          value={name}
          {...FIELDS.createSnapshot.name}
          onChange={(e) => setName(e.target.value)}
          placeholder="版本名，如：定稿前备份"
          className="min-w-0 flex-1 rounded-full border border-transparent bg-[var(--surface-2)] px-3.5 py-2 text-sm outline-none focus:border-[var(--accent)] focus:bg-[var(--surface)]"
        />
        <button
          type="submit"
          disabled={props.saving}
          className="shrink-0 rounded-full bg-[var(--accent)] px-3.5 py-2 text-sm font-medium text-[var(--on-accent)] disabled:opacity-50"
        >
          {props.saving ? "保存中…" : "保存版本"}
        </button>
      </form>
      {compareIds.length === 2 && (
        <div className="px-4 pt-2.5">
          <button type="button" aria-label="对比所选两个版本" disabled={previewBusy != null}
            onClick={() => void comparePair()}
            className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50">
            <GitCompare size={15} /> {previewBusy === -1 ? "对比中…" : "对比所选两个版本"}
          </button>
        </div>
      )}
      {previewError && <p className="px-4 pt-2 text-[13px] text-[var(--danger)]">{previewError}</p>}
      {(preview || pairDiff) && (
        <div aria-label="版本对比结果" className="mx-3 mt-2.5 shrink-0 overflow-y-auto rounded-2xl bg-[var(--surface-2)] p-3" style={{ maxHeight: "42%" }}>
          {pairDiff ? (
            <>
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <GitCompare size={15} className="text-[var(--accent)]" />
                「{pairDiff.aName}」→「{pairDiff.bName}」
              </p>
              {diffLines(pairDiff.diff, { added: "新增", removed: "删除" })}
            </>
          ) : preview ? (
            <>
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <Eye size={15} className="text-[var(--accent)]" />
                预览「{preview.snapshot.name || kindLabel(preview.snapshot.kind)}」
                <span className="text-xs font-normal text-[var(--dim)]">{preview.nodes.length} 张卡 · {preview.edgeCount} 条连线</span>
              </p>
              {preview.nodes.some((n) => (n.thumbUrl || n.imageUrl) && n.kind !== "audio" && n.kind !== "lottie") && (
                <ScrollRow label="该版本图片预览" regionLabel="该版本图片预览" className="mt-2" contentClassName="gap-1.5 pb-1">
                  {preview.nodes.filter((n) => (n.thumbUrl || n.imageUrl) && n.kind !== "audio" && n.kind !== "lottie").slice(0, 24).map((n) => (
                    <img key={n.id} src={n.thumbUrl ?? n.imageUrl ?? ""} alt={n.title || "版本图片"}
                      loading="lazy" decoding="async"
                      className="h-14 w-14 shrink-0 rounded-xl bg-[var(--surface)] object-cover" />
                  ))}
                </ScrollRow>
              )}
              <p className="mt-1 text-xs font-medium text-[var(--dim)]">和当前画布对比（恢复到这个版本会发生）：</p>
              {diffLines(diffBoardStates(preview.nodes, props.currentNodes), {
                added: "恢复后消失（当前新增）", removed: "恢复后回来",
              })}
              <button type="button" aria-label={`恢复到预览的版本 ${preview.snapshot.name || preview.snapshot.id}`}
                disabled={props.restoring}
                onClick={() => props.onRestore(preview.snapshot.id)}
                className="mt-2.5 w-full rounded-full bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50">
                {props.restoring ? "恢复中…" : "恢复到这个版本（先自动备份当前）"}
              </button>
            </>
          ) : null}
          <button type="button" aria-label="关闭版本对比结果"
            onClick={() => { setPreview(null); setPairDiff(null); }}
            className="mt-1.5 w-full rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--dim)]">
            关闭对比
          </button>
        </div>
      )}
      <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {props.loading && (
          <p className="flex items-center justify-center gap-2 px-2 py-6 text-sm text-[var(--dim)]">
            <Spinner size={16} /> 读取版本中…
          </p>
        )}
        {!props.loading && props.loadError && (
          <div className="px-2 py-6 text-center">
            <p className="text-sm text-[var(--dim)]">版本没读出来，版本还在。</p>
            <Button
              type="button"
              aria-label="重新读取版本历史"
              onClick={props.onRetryLoad}
              variant="ghost" className="mt-3"
            >
              重新读取
            </Button>
          </div>
        )}
        {!props.loading && !props.loadError && props.snapshots.length === 0 && (
          <p className="px-2 py-6 text-center text-sm text-[var(--dim)]">
            还没有版本。
          </p>
        )}
        {props.snapshots.map((snap, i) => (
          <div
            key={snap.id}
            className="stagger-in rounded-2xl px-2.5 py-2.5 hover:bg-[var(--surface-2)]"
            style={{ animationDelay: `${Math.min(i * 25, 200)}ms` }}
          >
            <div className="flex items-center gap-2">
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  snap.kind === "manual"
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "bg-[var(--surface-2)] text-[var(--dim)]"
                }`}
              >
                {kindLabel(snap.kind)}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {snap.name || kindLabel(snap.kind)}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--dim)]">
              {new Date(snap.createdAt).toLocaleString("zh-CN", {
                hour12: false,
              })}{" "}
              · {snap.nodeCount} 张卡 · {snap.edgeCount} 条连线
            </p>
            <div className="mt-2 flex gap-1.5">
              <button
                type="button"
                aria-label={`预览对比版本 ${snap.name || snap.id}`}
                disabled={previewBusy != null}
                onClick={() => void loadPreview(snap.id)}
                className="flex items-center gap-1 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-medium disabled:opacity-50"
              >
                {previewBusy === snap.id ? <Spinner size={12} /> : <Eye size={12} />}
                预览对比
              </button>
              <button
                type="button"
                aria-label={`${compareIds.includes(snap.id) ? "取消选入" : "选入"}版本对比 ${snap.name || snap.id}`}
                aria-pressed={compareIds.includes(snap.id)}
                onClick={() => setCompareIds((prev) =>
                  prev.includes(snap.id) ? prev.filter((x) => x !== snap.id) : [...prev.slice(-1), snap.id],
                )}
                className={`rounded-full px-3 py-1.5 text-xs font-medium ${compareIds.includes(snap.id) ? "bg-[var(--selection)] text-white" : "bg-[var(--surface)] text-[var(--dim)]"}`}
              >
                {compareIds.includes(snap.id) ? "已选入对比" : "选入对比"}
              </button>
            </div>
            <div className="mt-1.5 flex gap-2">
              {confirmRestoreId === snap.id ? (
                <button
                  type="button"
                  aria-label={`确认恢复到版本 ${snap.name || snap.id}`}
                  disabled={props.restoring}
                  onClick={() => {
                    props.onRestore(snap.id);
                    setConfirmRestoreId(null);
                  }}
                  className="flex-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--on-accent)] disabled:opacity-50"
                >
                  {props.restoring ? "恢复中…" : "确认恢复（先自动备份）"}
                </button>
              ) : (
                <button
                  type="button"
                  aria-label={`恢复到版本 ${snap.name || snap.id}`}
                  onClick={() => setConfirmRestoreId(snap.id)}
                  className="flex-1 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-medium"
                >
                  恢复到这个版本
                </button>
              )}
              {confirmDeleteId === snap.id ? (
                <button
                  type="button"
                  aria-label={`确认删除版本 ${snap.name || snap.id}`}
                  onClick={() => {
                    props.onDelete(snap.id);
                    setConfirmDeleteId(null);
                  }}
                  className="rounded-full bg-[var(--danger)] px-3 py-1.5 text-xs font-medium text-white"
                >
                  确认删
                </button>
              ) : (
                <button
                  type="button"
                  aria-label={`删除版本 ${snap.name || snap.id}`}
                  onClick={() => setConfirmDeleteId(snap.id)}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--danger)]"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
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
  const sorted = [...props.nodes].sort(
    (a, b) => a.y - b.y || a.x - b.x || a.z - b.z,
  );
  const index = Math.max(
    0,
    sorted.findIndex((n) => n.id === props.currentId),
  );
  const node = sorted[index] ?? null;
  const step = useCallback(
    (delta: number) => {
      if (sorted.length === 0) return;
      const next = sorted[(index + delta + sorted.length) % sorted.length];
      if (next) props.onSelect(next.id);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      className="backdrop-in absolute inset-0 z-50 flex flex-col backdrop-blur-sm"
      style={{ background: "rgba(10,10,14,0.88)" }}
      onClick={props.onClose}
    >
      <div
        className="flex items-center gap-2 px-4 pb-2 pt-safe-offset-3 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold tracking-tight">
            {node.title || "未命名"}
          </p>
          <p className="text-xs text-white/60">
            {KIND_META[node.kind].label} · {index + 1} / {sorted.length}
            {tagsOf(node).length > 0 ? ` · ${tagsOf(node).join(" ")}` : ""}
          </p>
        </div>
        <button
          type="button"
          aria-label="复制这张卡的提示词"
          onClick={() => props.onCopy(node)}
          className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-2 text-sm font-medium hover:bg-white/20"
        >
          <Copy size={15} /> <span className="hidden sm:inline">复制提示词</span>
        </button>
        {props.onEdit && (
          <button
            type="button"
            aria-label="编辑这张图片"
            onClick={() => props.onEdit?.(node)}
            className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-2 text-sm font-medium hover:bg-white/20"
          >
            <SquarePen size={15} /> 编辑
          </button>
        )}
        {props.onExportPng && (
          <button
            type="button"
            aria-label="导出这张图片为 PNG"
            onClick={() => props.onExportPng?.(node)}
            className="flex items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-white hover:opacity-90"
          >
            <ScissorsLineDashed size={15} /> 导出 PNG
          </button>
        )}
        <button
          type="button"
          aria-label="在画布上定位这张卡"
          onClick={() => props.onFocus(node)}
          className="hidden items-center gap-1 rounded-full bg-white/10 px-3 py-2 text-sm font-medium hover:bg-white/20 sm:flex"
        >
          <Maximize size={15} /> 定位
        </button>
        <button
          type="button"
          aria-label="下载这张图片"
          onClick={() => {
            void (async () => {
              try {
                const res = await fetch(node.imageUrl ?? "");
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
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
        >
          <Download size={17} />
        </button>
        <button
          type="button"
          aria-label="关闭图片预览"
          onClick={props.onClose}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
        >
          <X size={18} />
        </button>
      </div>
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-2 sm:px-16"
        onClick={(e) => e.stopPropagation()}
      >
        <SafeImage
          priority
          src={node.imageUrl ?? ""}
          placeholderSrc={node.thumbUrl ?? undefined}
          alt={`${node.title || KIND_META[node.kind].label}大图预览`}
          className="dialog-in max-h-full max-w-full rounded-2xl object-contain shadow-2xl"
        />
        {sorted.length > 1 && (
          <>
            <button
              type="button"
              aria-label="上一张图片"
              onClick={() => step(-1)}
              className="absolute left-2 top-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:left-4"
              style={{ transform: "translateY(-50%)" }}
            >
              <ChevronLeft size={22} />
            </button>
            <button
              type="button"
              aria-label="下一张图片"
              onClick={() => step(1)}
              className="absolute right-2 top-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:right-4"
              style={{ transform: "translateY(-50%)" }}
            >
              <ChevronRight size={22} />
            </button>
          </>
        )}
      </div>
      {promptText.trim() && (
        <div
          className="mx-auto w-full max-w-3xl px-4 pb-safe-offset-4"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="max-h-24 overflow-y-auto whitespace-pre-wrap break-words rounded-2xl bg-white/10 p-3 text-[13px] leading-relaxed text-white/85">
            {promptText}
          </p>
        </div>
      )}
    </div>
  );
}

// ---- Round 4 components: AI story project / variant picker /
// image editor / trash-activity-backup panel ----
