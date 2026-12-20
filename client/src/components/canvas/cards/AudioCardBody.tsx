// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { waveformPeaks, audioDurationOf, formatDuration } from "../../../lib/node-utils";
import { AudioLines, Lock, Pause, Play } from "lucide-react";
import { type RefObject, type CSSProperties, type Dispatch, type SetStateAction } from "react";
import { type CanvasNode } from "../../../lib/types";
import { FavoriteStar, IconButton } from "../../ui";

export function AudioCardBody(props: {
  audioDur: number;
  audioPlaying: boolean;
  audioRef: RefObject<HTMLAudioElement | null>;
  audioTime: number;
  favorite: boolean;
  layerLocked: boolean;
  layerVis: (id: string) => CSSProperties;
  node: CanvasNode;
  setAudioDur: Dispatch<SetStateAction<number>>;
  setAudioPlaying: Dispatch<SetStateAction<boolean>>;
  setAudioTime: Dispatch<SetStateAction<number>>;
}) {
  const { audioDur, audioPlaying, audioRef, audioTime, favorite, layerLocked, layerVis, node, setAudioDur, setAudioPlaying, setAudioTime } = props;
  return (
    <>
          <div className="flex h-full flex-col px-3.5 pb-3 pt-3">
            <div className="flex items-center gap-1.5 text-caption font-medium text-[var(--dim)]" style={layerVis("text")}>
              <AudioLines size={13} className="shrink-0 text-[var(--accent)]" />
              <span>{node.data.category || "音频"}</span>
              {layerLocked && <span className="ml-auto flex items-center gap-0.5 font-semibold text-[var(--accent)]"><Lock size={11} /> 卡片锁定</span>}
              {favorite && <FavoriteStar size={13} label="已收藏" className="ml-auto shrink-0" />}
            </div>
            <div aria-hidden="true" className="mt-2.5 flex min-h-12 flex-1 items-center gap-0.5 overflow-hidden rounded-xl bg-[var(--surface-2)] px-2.5" style={layerVis("waveform")}>
              {waveformPeaks(node).map((peak, i, arr) => {
                const progress = (audioDur || audioDurationOf(node)) > 0 ? audioTime / (audioDur || audioDurationOf(node)) : 0;
                const played = i / arr.length <= progress;
                return (
                  <span
                    key={i}
                    className="min-w-0 max-w-1 flex-1 rounded-full"
                    style={{
                      height: `${Math.max(12, peak)}%`,
                      background: played && node.imageUrl ? "var(--accent)" : node.imageUrl ? "var(--edge)" : "var(--border)",
                    }}
                  />
                );
              })}
            </div>
            <div className="mt-2.5 flex items-center gap-2" style={layerVis("text")}>
              <IconButton
                aria-label={audioPlaying ? `暂停「${node.title || "音频"}」` : `播放「${node.title || "音频"}」`}
                disabled={!node.imageUrl}
                onPointerDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  const el = audioRef.current;
                  if (!el) return;
                  if (audioPlaying) el.pause();
                  else void el.play().catch(() => undefined); // autoplay policy / interrupted load: icon follows onPlay/onPause, so state stays truthful
                }}
                variant="accent" className="shrink-0 justify-center"
              >
                {audioPlaying ? <Pause size={17} /> : <Play size={17} />}
              </IconButton>
              <span className="shrink-0 text-xs tabular-nums text-[var(--dim)]">
                {formatDuration(audioTime)} / {formatDuration(audioDur || audioDurationOf(node))}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs text-[var(--dim)]" title={node.imageUrl ? (node.data.note || node.data.fileName || "") : "点顶栏上传图标放音频"}>
                {node.imageUrl ? (node.data.note || node.data.fileName || "") : "点顶栏上传图标放音频"}
              </span>
            </div>
            {(node.data.transcript ?? "").trim() && (
              <p className="mt-1.5 line-clamp-2 text-label leading-relaxed text-[var(--dim)]" style={layerVis("text")}>「{node.data.transcript}」</p>
            )}
            {node.imageUrl && (
              <audio
                ref={audioRef}
                src={node.imageUrl}
                preload="metadata"
                onLoadedMetadata={(e) => setAudioDur(e.currentTarget.duration || 0)}
                onTimeUpdate={(e) => setAudioTime(e.currentTarget.currentTime)}
                onPlay={() => setAudioPlaying(true)}
                onPause={() => setAudioPlaying(false)}
                onEnded={() => { setAudioPlaying(false); setAudioTime(0); }}
              />
            )}
          </div>
    </>
  );
}
