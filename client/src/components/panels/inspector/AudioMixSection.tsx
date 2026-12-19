// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { audioDurationOf, formatDuration } from "../../../lib/node-utils";
import { dialogueFit, parseVolumeDb, audioMixHint } from "../../../lib/video";
import { type Dispatch, type SetStateAction } from "react";
import { InspectorSection } from "./InspectorSection";
import { type CanvasNode } from "../../../lib/types";

export function AudioMixSection(props: {
  audioMixOpen: boolean;
  data: Record<string, string>;
  node: CanvasNode;
  setAudioMixOpen: Dispatch<SetStateAction<boolean>>;
}) {
  const { audioMixOpen, data, node, setAudioMixOpen } = props;
  return (
    <>
        {node.kind === "audio" && (() => {
          const dur = audioDurationOf(node);
          const fit = dialogueFit(data.transcript ?? "", dur);
          const db = parseVolumeDb(data.volume);
          return (
            <InspectorSection
              title="混音与时间轴"
              hint={`${data.category || "配音"}${db != null ? ` · ${db > 0 ? "+" : ""}${db}dB` : ""}${dur > 0 ? ` · ${formatDuration(dur)}` : ""}`}
              open={audioMixOpen}
              onToggle={() => setAudioMixOpen((o) => !o)}
            >
              <p className="text-[13px] leading-relaxed">{audioMixHint(data)}</p>
              {(data.transcript ?? "").trim() && (
                <p className={`mt-1.5 text-[13px] leading-relaxed ${fit.level === "over" ? "text-[var(--danger)]" : "text-[var(--dim)]"}`}>
                  台词{dur > 0 ? fit.hint : `约需 ${fit.speechSec} 秒说完，上传音频后自动对时长`}
                </p>
              )}
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
                在镜头检查器里把这张音频连到镜头，时间线音频轨、字幕 SRT 和剪辑清单会自动带上{data.startAt ? `（开始偏移 ${data.startAt} 秒）` : ""}。说话人/音量/淡入淡出/节拍点在「更多设定」里改。
              </p>
            </InspectorSection>
          );
        })()}
    </>
  );
}
