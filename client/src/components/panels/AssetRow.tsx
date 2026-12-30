import type { NodeFn, IdFn } from "../../lib/app-shared";
import { localeTag } from "../../lib/i18n"; import { staggerDelay } from "../../lib/motion";
import { hasCardImage } from "../../lib/card-layers";
import { KIND_META } from "../../lib/kind-meta";
import { colorOf, isFavorite, isHidden, summaryLines, tagsOf } from "../../lib/node-utils";
import { memo } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { tintOf, ICON_SIZE } from "../../lib/tokens";
import type { AssetSortMode } from "../../lib/smart-assets";
import type { CanvasNode } from "../../lib/types";
import { SafeImage } from "../canvas/SafeImage";
import { Eye, EyeOff, Maximize, Sparkles } from "lucide-react";
import { FavoriteStar } from "../ui/Feedback";
import { IconButton, RowButton } from "../ui/Button";
import { Tooltip } from "../ui/Tooltip";

// the whole node list + ids) so chromePropsEqual can actually skip unchanged rows when the panel re-renders.
export const AssetRow = memo(function AssetRow(props: {
  node: CanvasNode;
  index: number;
  indent?: boolean;
  query: string;
  isCurrentHit: boolean;
  isSimilar: boolean;
  onToggleSimilar: IdFn;
  sortMode: AssetSortMode;
  usageCount: number;
  frameMemberCount: number;
  onFocus: NodeFn;
  onPreview: NodeFn;
  onToggleHidden: NodeFn;
  onToggleFavorite: NodeFn;
  /** Read-only: hide favorite/hidden toggles (v1.7.3 audit). */
  readOnly?: boolean;
}) {
  const { node: n, index: i, indent = false, query, isCurrentHit, isSimilar, onToggleSimilar, sortMode, usageCount, frameMemberCount, onFocus, onPreview, onToggleHidden, onToggleFavorite, readOnly } = props;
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
            className="flex h-9 w-9 shrink-0 u-cc r-sm"
            style={{ background: tintOf(n.color, 0.16), color: colorOf(n) }}
          >
            {KIND_META[n.kind].icon}
          </span>
        )}
        <span className="u-mf">
          <span className="flex items-center gap-1 truncate text-label font-medium" title={n.title || "未命名"}>
            <Tooltip text={n.title || "未命名"}>
              <span className={`truncate ${isHidden(n) ? "text-dim line-through" : ""}`} data-i18n-ignore={n.title ? true : undefined}>
                {n.title || "未命名"}
              </span>
            </Tooltip>
            {isFavorite(n) && (<FavoriteStar size={ICON_SIZE.xs} className="shrink-0" />)}
          </span>
          <span className="ui-trunc-dim" data-tooltip-text={`${n.kind === "frame" ? `${frameMemberCount} 张卡` : (summaryLines(n)[0] ?? "还没填内容")}${isHidden(n) ? " · 已隐藏" : ""}${tagsOf(n).length > 0 ? ` · ${tagsOf(n).join(" ")}` : ""}${sortMode === "usage" ? ` · 使用 ${usageCount} 次` : ""}${sortMode === "recent" && n.updatedAt ? ` · ${new Date(n.updatedAt).toLocaleDateString(localeTag())}` : ""}`}>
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
        data-tooltip-text="相似推荐"
        onClick={() => onToggleSimilar(n.id)}
        variant="row" width={32} shape="square" active={isSimilar} className="ui-icon-center"
      >
        <Sparkles size={ICON_SIZE.sm} />
      </IconButton>
      {hasCardImage(n) && (
        <IconButton
          aria-label={`预览${n.title || "未命名"}的图片`}
          onClick={() => onPreview(n)}
          variant="row" width={32} shape="square" className="ui-icon-center"
        >
          <Maximize size={ICON_SIZE.sm} />
        </IconButton>
      )}
      {!readOnly && (<>
      <IconButton
        aria-label={`${isHidden(n) ? "显示" : "隐藏"}${n.title || "未命名"}`}
        aria-pressed={isHidden(n)}
        data-tooltip-text={isHidden(n) ? "显示这张卡（Ctrl+Shift+H）" : "隐藏这张卡（Ctrl+Shift+H）"}
        onClick={() => onToggleHidden(n)}
        variant="row" width={32} shape="square" className="ui-icon-center"
      >
        {isHidden(n) ? <EyeOff size={ICON_SIZE.sm} /> : <Eye size={ICON_SIZE.sm} />}
      </IconButton>
      <IconButton
        aria-label={`${isFavorite(n) ? "取消收藏" : "收藏"}${n.title || "未命名"}`}
        aria-pressed={isFavorite(n)}
        onClick={() => onToggleFavorite(n)}
        variant="row" width={32} shape="square" className="ui-icon-center"
      >
        <FavoriteStar size={ICON_SIZE.sm} filled={isFavorite(n)} />
      </IconButton>
      </>)}
    </div>
  );
}, chromePropsEqual);
