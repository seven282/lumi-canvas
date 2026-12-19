// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { lottieSettingsOf, lottieSummaryOf } from "../../../lib/lottie";
import { LottiePlayer } from "../../panels/AnimSections";
import { CirclePlay, Lock, Star, Pause, Play } from "lucide-react";
import { useLottiePlayback } from "../../../hooks/useLottiePlayback";
import { type CSSProperties } from "react";
import { type CanvasNode } from "../../../lib/types";

export function LottieCardBody(props: {
  favorite: boolean;
  layerLocked: boolean;
  layerVis: (id: string) => CSSProperties;
  node: CanvasNode;
}) {
  const { favorite, layerLocked, layerVis, node } = props;
  // Autoplay policy (v1.4.2): reduced motion / off-screen /
  // background pause + resume, manual pause stays paused — see
  // lib/lottie-playback.ts. The button below is the only control.
  const { playing: lottiePlaying, toggle, observeRef } = useLottiePlayback();
  return (
    <>
          <div className="flex h-full flex-col px-3.5 pb-3 pt-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--dim)]" style={layerVis("text")}>
              <CirclePlay size={13} className="shrink-0 text-[var(--accent)]" />
              <span className="truncate">{node.data.category || "Lottie 动画"}</span>
              {layerLocked && <span className="ml-auto flex items-center gap-0.5 font-semibold text-[var(--accent)]"><Lock size={11} /> 卡片锁定</span>}
              {favorite && <Star size={13} fill="#f59e0b" color="#f59e0b" aria-label="已收藏" className="ml-auto shrink-0" />}
            </div>
            <div ref={observeRef} className="relative mt-2.5 min-h-12 flex-1 overflow-hidden rounded-xl bg-[var(--surface-2)]" style={layerVis("lottie")}>
              {node.imageUrl ? (
                <LottiePlayer
                  url={node.imageUrl}
                  settings={lottieSettingsOf(node.data)}
                  playing={lottiePlaying}
                  className="absolute inset-0 [&>svg]:h-full [&>svg]:w-full"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-1.5 px-3 text-center text-xs text-[var(--dim)]">
                  <CirclePlay size={20} strokeWidth={1.6} />
                  选中后点顶栏上传图标，放 Lottie JSON
                </div>
              )}
            </div>
            <div className="mt-2.5 flex items-center gap-2" style={layerVis("text")}>
              <button
                type="button"
                aria-label={lottiePlaying ? `暂停「${node.title || "Lottie 动画"}」` : `播放「${node.title || "Lottie 动画"}」`}
                disabled={!node.imageUrl}
                onPointerDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  toggle();
                }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] disabled:opacity-40"
              >
                {lottiePlaying ? <Pause size={16} /> : <Play size={16} />}
              </button>
              <span className="min-w-0 flex-1 truncate text-xs text-[var(--dim)]">
                {node.imageUrl ? lottieSummaryOf(node.data) : "AE / LottieFiles 导出的 .json"}
              </span>
            </div>
            {(node.data.note ?? "").trim() && (
              <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-[var(--dim)]" style={layerVis("text")}>{node.data.note}</p>
            )}
          </div>
    </>
  );
}
