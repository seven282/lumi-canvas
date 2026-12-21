import { parseDurationSeconds } from "../../../lib/primitives";
import { audioDurationOf, sortedShots } from "../../../lib/node-utils";
import { suggestedShotDuration, voiceAlignment } from "../../../lib/voice-align";
import { planSubtitleFix, shotQcChecks, qcSummary } from "../../../lib/video";
import { planQcAutofill } from "../../../lib/shot-pipeline";
import { hasCardImage } from "../../../lib/card-layers";
import { type InspectorProps } from "../Inspector";
import { type Dispatch, type SetStateAction } from "react";
import { InspectorSection } from "./InspectorSection";
import { type CanvasNode } from "../../../lib/types";
import { Button, ToggleChip } from "../../ui/Button";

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
            prevVisualAnchor: prev?.data.visualAnchor,
            prevLastFrameId: prev?.data.lastFrameId,
            hasNext: idx >= 0 && idx < order.length - 1,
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
              {(sum.warn > 0 || sum.missing > 0) && (
                <Button variant="primary" size="sm" className="mb-2 w-full"
                  aria-label="一键补齐镜头质检缺项：景别运镜光线节拍主体引用首尾帧负面词"
                  onClick={() => {
                    const subject = props.allNodes.find(
                      (n) => n.kind === "subject" || n.kind === "character",
                    );
                    const plan = planQcAutofill(data, {
                      linkedSubjects: props.linkedCharacters.length,
                      subjectCandidateId: subject?.id ?? null,
                      imageNodeId: hasCardImage(node) ? node.id : null,
                    });
                    if (Object.keys(plan.patch).length > 0) {
                      setData((d) => ({ ...d, ...plan.patch }));
                    }
                    if (plan.linkSubjectId && subject) {
                      props.onToggleShotLink(subject);
                    }
                    props.showNotice(
                      plan.filled.length > 0
                        ? `已补齐：${plan.filled.join("、")}，保存后质检更新`
                        : "没有可自动补齐的项，主体/首帧请手动挂",
                    );
                  }}
                >
                  一键补齐缺项
                </Button>
              )}
              {checks.some((c) => c.key.startsWith("subtitle-") && c.status !== "ok") && (
                <Button variant="primary" size="sm" className="mb-2 w-full"
                  aria-label="一键修复字幕：去重只留一层、提前开始或延长台词、字幕与台词对齐"
                  onClick={() => {
                    const fix = planSubtitleFix(data, parseDurationSeconds(data.duration));
                    if (Object.keys(fix.patch).length > 0) {
                      setData((d) => ({ ...d, ...fix.patch }));
                    }
                    props.showNotice(
                      fix.fixed.length > 0
                        ? `字幕已修复：${fix.fixed.join("；")}，保存后质检更新`
                        : "字幕问题需手动处理（画面内置文字请重出该镜）",
                    );
                  }}
                >
                  一键修复字幕
                </Button>
              )}
              <ul className="space-y-1.5">
                {checks.map((c) => (
                  <li key={c.key} className="flex items-start gap-2 text-label leading-relaxed">
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-caption font-bold ${
                        c.status === "ok"
                          ? "bg-success-soft text-success"
                          : c.status === "warn"
                            ? "bg-warning-soft text-warning"
                            : "bg-danger-soft text-danger"
                      }`}
                    >
                      {c.status === "ok" ? "✓" : c.status === "warn" ? "!" : "✗"}
                    </span>
                    <span className="min-w-0">
                      <span className="font-medium">{c.label}</span>
                      <span className="text-dim"> · {c.hint}</span>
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
                  <div className="mt-3 rounded-card bg-surface-2 px-3 py-2.5">
                    <p className="text-xs font-semibold">配音对齐</p>
                    <p
                      role="status"
                      className={`mt-1 text-label leading-relaxed ${align.level === "audio-longer" ? "font-medium text-danger" : "text-dim"}`}
                    >
                      {align.hint}
                    </p>
                    {suggestion.sec > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="text-label text-dim">{suggestion.hint}</span>
                        {shotSec !== suggestion.sec && (
                          <Button variant="primary" size="sm"
                            aria-label={`应用建议时长 ${suggestion.sec} 秒到这个镜头`}
                            onClick={() =>
                              setData((d) => ({ ...d, duration: `${suggestion.sec} 秒` }))
                            }
                          >
                            应用 {suggestion.sec} 秒
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
              <p className="mt-3 text-xs font-medium text-dim">看完生成片段下结论（重点看尾 2 秒和接缝）</p>
              <div className="mt-1.5 flex gap-1.5" role="group" aria-label="质检结论">
                {["通过", "需修复", "废弃"].map((v) => (
                  <ToggleChip
                    key={v}
                    aria-label={`质检结论：${v}`}
                    aria-pressed={verdict === v}
                    onClick={() => setData((d) => ({ ...d, qcVerdict: verdict === v ? "未检" : v }))}
                    active={verdict === v} size="md" className="flex-1 py-2 text-label"
                  >
                    {v}
                  </ToggleChip>
                ))}
              </div>
              {verdict === "需修复" && (
                <p className="ui-hint-mt">修复只改一个变量；备注在质检备注里写。</p>
              )}
            </InspectorSection>
          );
        })()}
    </>
  );
}
