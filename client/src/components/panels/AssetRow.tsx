// One asset-list row (v1.4.0 split from AssetPanels.tsx):
// thumbnail/icon, title, summary, similar/preview/hide/fav.
import { hasCardImage } from "../../lib/core";
import { KIND_META } from "../../lib/kind-meta";
import { colorOf, frameMembers, isFavorite, isHidden, summaryLines, tagsOf } from "../../lib/node-utils";
import { tintOf } from "../../lib/tokens";
import { type AssetSortMode } from "../../lib/smart-assets";
import { type CanvasNode } from "../../lib/types";
import { SafeImage } from "../canvas/SafeImage";
import { Eye, EyeOff, Maximize, Sparkles, Star } from "lucide-react";

export function AssetRow(props: {
  node: CanvasNode;
  index: number;
  indent?: boolean;
  query: string;
  currentHitId: number | null;
  similarForId: number | null;
  onToggleSimilar: (id: number) => void;
  sortMode: AssetSortMode;
  usageCount: number;
  nodes: CanvasNode[];
  onFocus: (n: CanvasNode) => void;
  onPreview: (n: CanvasNode) => void;
  onToggleHidden: (n: CanvasNode) => void;
  onToggleFavorite: (n: CanvasNode) => void;
}) {
  const { node: n, index: i, indent = false, query, currentHitId, similarForId, onToggleSimilar, sortMode, usageCount, nodes, onFocus, onPreview, onToggleHidden, onToggleFavorite } = props;
  return (
    <div
      key={n.id}
      id={`asset-row-${n.id}`}
      className={`${query ? "" : "stagger-in"} flex w-full items-center gap-0.5 rounded-xl pr-1 hover:bg-[var(--surface-2)] ${n.id === currentHitId ? "bg-[var(--accent-soft)]" : ""} ${indent ? "ml-5 w-[calc(100%-20px)]" : ""}`}
      style={query ? undefined : { animationDelay: `${Math.min(i * 25, 200)}ms` }}
    >
      <button
        type="button"
        aria-label={`定位到${n.title || "未命名"}`}
        onClick={() => onFocus(n)}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-1.5 py-1.5 text-left"
      >
        {hasCardImage(n) ? (
          <SafeImage
            src={n.thumbUrl ?? n.imageUrl ?? ""}
            alt=""
            compact
            className="h-9 w-9 shrink-0 rounded-lg object-cover"
          />
        ) : (
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]"
            style={{ background: tintOf(n.color, 0.16), color: colorOf(n) }}
          >
            {KIND_META[n.kind].icon}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 truncate text-[13px] font-medium">
            <span className={`truncate ${isHidden(n) ? "text-[var(--dim)] line-through" : ""}`}>
              {n.title || "未命名"}
            </span>
            {isFavorite(n) && (
              <Star size={12} fill="#f59e0b" color="#f59e0b" className="shrink-0" />
            )}
          </span>
          <span className="block truncate text-xs text-[var(--dim)]">
            {n.kind === "frame"
              ? `${frameMembers(n, nodes).length} 张卡`
              : (summaryLines(n)[0] ?? "还没填内容")}
            {isHidden(n) ? " · 已隐藏" : ""}
            {tagsOf(n).length > 0 ? ` · ${tagsOf(n).join(" ")}` : ""}
            {sortMode === "usage" ? ` · 使用 ${usageCount} 次` : ""}
            {sortMode === "recent" && n.updatedAt ? ` · ${new Date(n.updatedAt).toLocaleDateString("zh-CN")}` : ""}
          </span>
        </span>
      </button>
      <button
        type="button"
        aria-label={`看与${n.title || "未命名"}相似的卡`}
        aria-pressed={similarForId === n.id}
        title="相似推荐"
        onClick={() => onToggleSimilar(n.id)}
        className={`flex h-9 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--surface)] ${similarForId === n.id ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}
      >
        <Sparkles size={15} />
      </button>
      {hasCardImage(n) && (
        <button
          type="button"
          aria-label={`预览${n.title || "未命名"}的图片`}
          onClick={() => onPreview(n)}
          className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
        >
          <Maximize size={15} />
        </button>
      )}
      <button
        type="button"
        aria-label={`${isHidden(n) ? "显示" : "隐藏"}${n.title || "未命名"}`}
        aria-pressed={isHidden(n)}
        title={isHidden(n) ? "显示这张卡" : "隐藏这张卡"}
        onClick={() => onToggleHidden(n)}
        className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
      >
        {isHidden(n) ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
      <button
        type="button"
        aria-label={`${isFavorite(n) ? "取消收藏" : "收藏"}${n.title || "未命名"}`}
        aria-pressed={isFavorite(n)}
        onClick={() => onToggleFavorite(n)}
        className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)]"
      >
        <Star
          size={15}
          fill={isFavorite(n) ? "#f59e0b" : "none"}
          color={isFavorite(n) ? "#f59e0b" : "currentColor"}
        />
      </button>
    </div>
  );
}
