// One asset-list row (v1.4.0 split from AssetPanels.tsx):
// thumbnail/icon, title, summary, similar/preview/hide/fav.
import { localeTag } from "../../lib/i18n"; import { staggerDelay } from "../../lib/motion";
import { hasCardImage } from "../../lib/card-layers";
import { KIND_META } from "../../lib/kind-meta";
import { colorOf, isFavorite, isHidden, summaryLines, tagsOf } from "../../lib/node-utils";
import { memo } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { tintOf } from "../../lib/tokens";
import { type AssetSortMode } from "../../lib/smart-assets";
import { type CanvasNode } from "../../lib/types";
import { SafeImage } from "../canvas/SafeImage";
import { Eye, EyeOff, Maximize, Sparkles } from "lucide-react";
import { FavoriteStar } from "../ui/Feedback";
import { IconButton, RowButton } from "../ui/Button";

// Memoised (fix 284): props are narrowed to per-row values
// (isCurrentHit / isSimilar / frameMemberCount instead of the
// whole node list + ids) so chromePropsEqual can actually skip
// unchanged rows when the panel re-renders.
export const AssetRow = memo(function AssetRow(props: {
  node: CanvasNode;
  index: number;
  indent?: boolean;
  query: string;
  isCurrentHit: boolean;
  isSimilar: boolean;
  onToggleSimilar: (id: number) => void;
  sortMode: AssetSortMode;
  usageCount: number;
  frameMemberCount: number;
  onFocus: (n: CanvasNode) => void;
  onPreview: (n: CanvasNode) => void;
  onToggleHidden: (n: CanvasNode) => void;
  onToggleFavorite: (n: CanvasNode) => void;
}) {
  const { node: n, index: i, indent = false, query, isCurrentHit, isSimilar, onToggleSimilar, sortMode, usageCount, frameMemberCount, onFocus, onPreview, onToggleHidden, onToggleFavorite } = props;
  return (
    <div
      key={n.id}
      id={`asset-row-${n.id}`}
      className={`${query ? "" : "stagger-in"} flex w-full items-center gap-0.5 rounded-xl pr-1 hover:bg-surface-2 ${isCurrentHit ? "bg-accent-soft" : ""} ${indent ? "ml-5 w-indent" : ""}`}
      style={query ? undefined : { animationDelay: staggerDelay(Math.min(i * 0.5, 3.5)) }}
    >
      <RowButton
        aria-label={`定位到${n.title || "未命名"}`}
        onClick={() => onFocus(n)}
        variant="bare" className="flex-1 min-w-0 rounded-xl px-1.5 py-1.5"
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
            className="flex h-9 w-9 shrink-0 items-center justify-center r-sm"
            style={{ background: tintOf(n.color, 0.16), color: colorOf(n) }}
          >
            {KIND_META[n.kind].icon}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 truncate text-label font-medium">
            <span className={`truncate ${isHidden(n) ? "text-dim line-through" : ""}`} title={n.title || "未命名"} data-i18n-ignore={n.title ? true : undefined}>
              {n.title || "未命名"}
            </span>
            {isFavorite(n) && (
              <FavoriteStar size={13} className="shrink-0" />
            )}
          </span>
          <span className="block truncate text-xs text-dim" title={`${n.kind === "frame" ? `${frameMemberCount} 张卡` : (summaryLines(n)[0] ?? "还没填内容")}${isHidden(n) ? " · 已隐藏" : ""}${tagsOf(n).length > 0 ? ` · ${tagsOf(n).join(" ")}` : ""}${sortMode === "usage" ? ` · 使用 ${usageCount} 次` : ""}${sortMode === "recent" && n.updatedAt ? ` · ${new Date(n.updatedAt).toLocaleDateString(localeTag())}` : ""}`}>
            {n.kind === "frame"
              ? `${frameMemberCount} 张卡`
              : (summaryLines(n)[0] ?? "还没填内容")}
            {isHidden(n) ? " · 已隐藏" : ""}
            {tagsOf(n).length > 0 ? ` · ${tagsOf(n).join(" ")}` : ""}
            {sortMode === "usage" ? ` · 使用 ${usageCount} 次` : ""}
            {sortMode === "recent" && n.updatedAt ? ` · ${new Date(n.updatedAt).toLocaleDateString(localeTag())}` : ""}
          </span>
        </span>
      </RowButton>
      <IconButton
        aria-label={`看与${n.title || "未命名"}相似的卡`}
        aria-pressed={isSimilar}
        title="相似推荐"
        onClick={() => onToggleSimilar(n.id)}
        variant="row" width={32} shape="square" active={isSimilar} className="shrink-0 justify-center hover:bg-surface"
      >
        <Sparkles size={15} />
      </IconButton>
      {hasCardImage(n) && (
        <IconButton
          aria-label={`预览${n.title || "未命名"}的图片`}
          onClick={() => onPreview(n)}
          variant="row" width={32} shape="square" className="shrink-0 justify-center hover:bg-surface"
        >
          <Maximize size={15} />
        </IconButton>
      )}
      <IconButton
        aria-label={`${isHidden(n) ? "显示" : "隐藏"}${n.title || "未命名"}`}
        aria-pressed={isHidden(n)}
        title={isHidden(n) ? "显示这张卡" : "隐藏这张卡"}
        onClick={() => onToggleHidden(n)}
        variant="row" width={32} shape="square" className="shrink-0 justify-center hover:bg-surface"
      >
        {isHidden(n) ? <EyeOff size={15} /> : <Eye size={15} />}
      </IconButton>
      <IconButton
        aria-label={`${isFavorite(n) ? "取消收藏" : "收藏"}${n.title || "未命名"}`}
        aria-pressed={isFavorite(n)}
        onClick={() => onToggleFavorite(n)}
        variant="row" width={32} shape="square" className="shrink-0 justify-center hover:bg-surface"
      >
        <FavoriteStar size={15} filled={isFavorite(n)} />
      </IconButton>
    </div>
  );
}, chromePropsEqual);
