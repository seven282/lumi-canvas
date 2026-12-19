// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { parseDurationSeconds } from "../../../lib/core";
import { audioDurationOf, sortedShots } from "../../../lib/node-utils";
import { suggestedShotDuration, voiceAlignment } from "../../../lib/voice-align";
import { shotQcChecks, qcSummary } from "../../../lib/video";
import { type InspectorProps } from "../Inspector";
import { type Dispatch, type SetStateAction } from "react";
import { InspectorSection } from "./InspectorSection";
import { type CanvasNode } from "../../../lib/types";

export function ShotQcSection(input: {
  data: Record<string, string>;
  node: CanvasNode;
  props: InspectorProps;
  qcOpen: boolean;
  setData: Dispatch<SetStateAction<Record<string, string>>>;
  setQcOpen: Dispatch<SetStateAction<boolean>>;
}) {
  const { data, node, props, qcOpen, setData, setQcOpen } = input;
  return (
    <>
        {node.kind === "shot" && (() => {
          const order = sortedShots(props.allNodes);
          const idx = order.findIndex((x) => x.id === node.id);
          const prev = idx > 0 ? order[idx - 1] : undefined;
          const checks = shotQcChecks(data, {
            linkedSubjects: props.linkedCharacters.length,
            hasFirstFrame: !!data.firstFrameId,
            hasLastFrame: !!data.lastFrameId,
            durationSec: parseDurationSeconds(data.duration),
            prevDirection: prev?.data.screenDir,
            prevLighting: prev?.data.lighting,
            prevScene: prev?.data.scene,
          });
          const sum = qcSummary(checks);
          const verdict = data.qcVerdict || "未检";
          return (
            <InspectorSection
              title="镜头质检"
              hint={`${verdict} · ${sum.ok} 过${sum.warn ? ` / ${sum.warn} 警告` : ""}${sum.missing ? ` / ${sum.missing} 缺失` : ""}`}
              open={qcOpen}
              onToggle={() => setQcOpen((o) => !o)}
            >
              <ul className="space-y-1.5">
                {checks.map((c) => (
                  <li key={c.key} className="flex items-start gap-2 text-[13px] leading-relaxed">
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                        c.status === "ok"
                          ? "bg-[var(--success-soft)] text-[var(--success)]"
                          : c.status === "warn"
                            ? "bg-[var(--warning-soft)] text-[var(--warning)]"
                            : "bg-[var(--danger-soft)] text-[var(--danger)]"
                      }`}
                    >
                      {c.status === "ok" ? "✓" : c.status === "warn" ? "!" : "✗"}
                    </span>
                    <span className="min-w-0">
                      <span className="font-medium">{c.label}</span>
                      <span className="text-[var(--dim)]"> · {c.hint}</span>
                    </span>
                  </li>
                ))}
              </ul>
              {(() => {
                // 配音对齐 + 镜头时长建议： linked voice audio is
                // the witness, dialogue estimate is the fallback.
                const audioSec = Math.max(
                  0,
                  ...props.linkedAudio.map((a) => audioDurationOf(a)),
                );
                const shotSec = parseDurationSeconds(data.duration);
                const align = voiceAlignment(shotSec, audioSec);
                const suggestion = suggestedShotDuration({
                  dialogue: data.dialogue,
                  audioSec,
                });
                return (
                  <div className="mt-3 rounded-2xl bg-[var(--surface-2)] px-3 py-2.5">
                    <p className="text-xs font-semibold">配音对齐</p>
                    <p
                      role="status"
                      className={`mt-1 text-[13px] leading-relaxed ${align.level === "audio-longer" ? "font-medium text-[var(--danger)]" : "text-[var(--dim)]"}`}
                    >
                      {align.hint}
                    </p>
                    {suggestion.sec > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="text-[13px] text-[var(--dim)]">{suggestion.hint}</span>
                        {shotSec !== suggestion.sec && (
                          <button
                            type="button"
                            aria-label={`应用建议时长 ${suggestion.sec} 秒到这个镜头`}
                            onClick={() =>
                              setData((d) => ({ ...d, duration: `${suggestion.sec} 秒` }))
                            }
                            className="rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--on-accent)]"
                          >
                            应用 {suggestion.sec} 秒
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
              <p className="mt-3 text-xs font-medium text-[var(--dim)]">看完生成片段下结论（重点看尾 2 秒和接缝）</p>
              <div className="mt-1.5 flex gap-1.5" role="group" aria-label="质检结论">
                {["通过", "需修复", "废弃"].map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-label={`质检结论：${v}`}
                    aria-pressed={verdict === v}
                    onClick={() => setData((d) => ({ ...d, qcVerdict: verdict === v ? "未检" : v }))}
                    className={`flex-1 rounded-full px-3 py-2 text-[13px] font-medium ${verdict === v ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                  >
                    {v}
                  </button>
                ))}
              </div>
              {verdict === "需修复" && (
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">修复只改一个变量（运镜/负面词/首帧选一），改多了不知道是哪处起作用。备注写在「更多设定 → 质检备注」。</p>
              )}
            </InspectorSection>
          );
        })()}
    </>
  );
}
