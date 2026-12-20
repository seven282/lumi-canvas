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
              <p className="text-label leading-relaxed">{audioMixHint(data)}</p>
              {(data.transcript ?? "").trim() && (
                <p className={`mt-1.5 text-label leading-relaxed ${fit.level === "over" ? "text-danger" : "text-dim"}`}>
                  台词{dur > 0 ? fit.hint : `约需 ${fit.speechSec} 秒说完，上传音频后自动对时长`}
                </p>
              )}
              <p className="mt-1.5 text-xs leading-relaxed text-dim">
                把音频连到镜头，时间线与字幕自动带上{data.startAt ? `（开始偏移 ${data.startAt} 秒）` : ""}。音量等在更多设定里改。
              </p>
            </InspectorSection>
          );
        })()}
    </>
  );
}
