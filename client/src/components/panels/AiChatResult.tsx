// AI chat sent-log + assistant result (v1.4.0 split from
// AiChatComposer.tsx): write-back / create-shots / save-note.
import { copyText } from "../../lib/app-shared";
import { type CanvasNode } from "../../lib/types";
import { Spinner } from "../ui";
import { Clapperboard } from "lucide-react";

export interface AiChatResultData {
  nodeId: number;
  mode: "rewrite-prompt" | "dialogue" | "split-shots" | "ask";
  text: string;
  shots: {
    title: string;
    scene: string;
    action: string;
    camera: string;
    dialogue: string;
    duration: string;
    shotSize: string;
    angle: string;
    lighting: string;
    beats: string;
  }[];
}

export function AiChatResult(props: {
  sentLog: { text: string; note: string }[];
  aiPending: boolean;
  aiResult: AiChatResultData | null;
  aiNode: CanvasNode | null;
  aiCreatingShots: boolean;
  writeBackAi: () => void;
  createAiShots: () => Promise<void>;
  saveAiAsNote: () => Promise<void>;
  showNotice: (t: string) => void;
}) {
  const { sentLog, aiResult, aiNode, aiCreatingShots, writeBackAi, createAiShots, saveAiAsNote, showNotice } = props;
  return (
    <>
      {(sentLog.length > 0 || aiResult || props.aiPending) && (
        <div className="scroll-fade-y mt-2 max-h-64 space-y-2 overflow-y-auto px-1">
          {sentLog.map((m, i) => (
            <div key={i}>
              <p className="ml-auto w-fit max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-[var(--accent)] px-3 py-2 text-[13px] leading-relaxed text-[var(--on-accent)]">
                {m.text}
              </p>
              <p className="mt-1 text-right text-[11px] text-[var(--dim)]">
                {m.note}
              </p>
            </div>
          ))}
          {props.aiPending && (
            <p className="flex items-center gap-1.5 text-xs text-[var(--dim)]">
              <Spinner size={13} /> AI 正在看这张卡…
            </p>
          )}
          {aiResult && aiNode && aiResult.nodeId === aiNode.id && (
            <div className="rounded-2xl bg-[var(--surface-2)] p-2.5">
              {aiResult.text && (
                <p className="max-h-48 overflow-y-auto whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[var(--text)]">
                  {aiResult.text}
                </p>
              )}
              {aiResult.shots.length > 0 && (
                <ul className="mt-1.5 max-h-48 space-y-1 overflow-y-auto text-[13px] leading-relaxed text-[var(--text)]">
                  {aiResult.shots.map((shot, i) => (
                    <li key={i}>
                      <span className="font-medium">{shot.title}</span>
                      <span className="text-[var(--dim)]">
                        {shot.shotSize ? ` · ${shot.shotSize}` : ""}
                        {shot.scene ? ` · ${shot.scene}` : ""}
                        {shot.action ? ` · ${shot.action}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {((aiResult.mode === "rewrite-prompt" &&
                  aiNode.kind !== "ipadapter" &&
                  aiNode.kind !== "instantid" &&
                  aiNode.kind !== "frame") ||
                  (aiResult.mode === "dialogue" &&
                    (aiNode.kind === "shot" ||
                      aiNode.kind === "character" ||
                      aiNode.kind === "note" ||
                      aiNode.kind === "comment"))) &&
                  aiResult.text.trim() && (
                    <button
                      type="button"
                      aria-label="把 AI 结果写回这张卡"
                      onClick={writeBackAi}
                      className="min-h-0 rounded-full bg-[var(--accent)] px-3 py-1.5 text-[13px] font-medium text-[var(--on-accent)]"
                    >
                      写回卡片
                    </button>
                  )}
                {aiResult.mode === "split-shots" &&
                  aiResult.shots.length > 0 && (
                    <button
                      type="button"
                      aria-label="创建 AI 拆出的镜头卡"
                      disabled={aiCreatingShots}
                      onClick={() => void createAiShots()}
                      className="flex min-h-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-[13px] font-medium text-[var(--on-accent)] disabled:opacity-50"
                    >
                      {aiCreatingShots ? (
                        <Spinner size={13} />
                      ) : (
                        <Clapperboard size={13} />
                      )}
                      创建 {aiResult.shots.length} 张镜头卡
                    </button>
                  )}
                {aiResult.text.trim() && (
                  <>
                    <button
                      type="button"
                      aria-label="把 AI 结果存为便签卡"
                      onClick={() => void saveAiAsNote()}
                      className="min-h-0 rounded-full bg-[var(--surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--text)]"
                    >
                      存为便签
                    </button>
                    <button
                      type="button"
                      aria-label="复制 AI 结果"
                      onClick={() =>
                        void copyText(aiResult.text).then((ok) =>
                          showNotice(
                            ok ? "已复制" : "复制失败，请手动选中",
                          ),
                        )
                      }
                      className="min-h-0 rounded-full bg-[var(--surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--text)]"
                    >
                      复制
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
