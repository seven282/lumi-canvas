import { lottieSettingsOf, lottieSummaryOf } from "../../../lib/lottie";
import { ICON_SIZE } from "../../../lib/tokens";
import { LottiePlayer } from "../../panels/AnimSections";
import { CirclePlay, Lock, Pause, Play } from "lucide-react";
import { useLottiePlayback } from "../../../hooks/useLottiePlayback";
import type { CSSProperties } from "react";
import type { CanvasNode } from "../../../lib/types";
import { FavoriteStar } from "../../ui/Feedback";
import { IconButton } from "../../ui/Button";

export function LottieCardBody(props: {
  favorite: boolean;
  layerLocked: boolean;
  layerVis: (id: string) => CSSProperties;
  node: CanvasNode;
}) {
  const { favorite, layerLocked, layerVis, node } = props;
  // lib/lottie-playback.ts. The button below is the only control.
  const { playing: lottiePlaying, pauseReason, toggle, observeRef } = useLottiePlayback();
  return (
    <>
          <div className="flex h-full flex-col px-3.5 pb-3 pt-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-dim" style={layerVis("text")}>
              <CirclePlay size={ICON_SIZE.xs} className="shrink-0 text-accent" />
              <span className="truncate" title={node.data.category || "Lottie 动画"} data-tooltip-text={node.data.category || "Lottie 动画"}>{node.data.category || "Lottie 动画"}</span>
              {layerLocked && <span className="ml-auto flex items-center gap-0.5 font-semibold text-accent"><Lock size={ICON_SIZE.badge} /> 卡片锁定</span>}
              {favorite && <FavoriteStar size={ICON_SIZE.xs} label="已收藏" className="ml-auto shrink-0" />}
            </div>
            <div ref={observeRef} className="relative mt-2.5 min-h-12 flex-1 overflow-hidden rounded-xl bg-surface-2" style={layerVis("lottie")}>
              {node.imageUrl ? (
                <LottiePlayer
                  url={node.imageUrl}
                  settings={lottieSettingsOf(node.data)}
                  playing={lottiePlaying}
                  className="absolute inset-0 [&>svg]:h-full [&>svg]:w-full"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-1.5 px-3 text-center text-xs text-dim">
                  <CirclePlay size={ICON_SIZE.lg} strokeWidth={1.6} />
                  选中后点顶栏上传图标，放 Lottie JSON
                </div>
              )}
            </div>
            <div className="ui-row-gap" style={layerVis("text")}>
              <IconButton
                aria-label={lottiePlaying ? `暂停「${node.title || "Lottie 动画"}」` : `播放「${node.title || "Lottie 动画"}」`}
                disabled={!node.imageUrl}
                onPointerDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  toggle();
                }}
                variant="accent" className="shrink-0 justify-center"
              >
                {lottiePlaying ? <Pause size={ICON_SIZE.md} /> : <Play size={ICON_SIZE.md} />}
              </IconButton>
              <span className="min-w-0 flex-1 truncate text-xs text-dim" title={pauseReason === "reduced-motion" && node.imageUrl ? "系统减少动态已暂停，点播放可手动播放" : node.imageUrl ? lottieSummaryOf(node.data) : "AE / LottieFiles 导出的 .json"} data-tooltip-text={pauseReason === "reduced-motion" && node.imageUrl ? "系统减少动态已暂停，点播放可手动播放" : node.imageUrl ? lottieSummaryOf(node.data) : "AE / LottieFiles 导出的 .json"}>
                {pauseReason === "reduced-motion" && node.imageUrl ? "系统减少动态已暂停，点播放可手动播放" : node.imageUrl ? lottieSummaryOf(node.data) : "AE / LottieFiles 导出的 .json"}
              </span>
            </div>
            {(node.data.note ?? "").trim() && (
              <p className="mt-1.5 line-clamp-2 text-label leading-relaxed text-dim" style={layerVis("text")}>{node.data.note}</p>
            )}
          </div>
    </>
  );
}
